import { Queue } from 'bullmq';
import Redis from 'ioredis';

import { ERROR_MESSAGES } from '@/constants/error-messages';

import { logger } from '../logger';
import { QUILL_REDIS_PREFIX } from '../redis';
import {
  acknowledgeDispatch,
  claimDispatchBatch,
  type Task,
  type TaskJob,
  type TaskKind,
} from './tasks';

export const QUEUE_NAMES = {
  notifications: 'quill-notifications',
  refunds: 'quill-refunds',
  payments: 'quill-payments',
  lifecycle: 'quill-lifecycle',
} as const;
export type QueueKey = keyof typeof QUEUE_NAMES;
export const queueForTask: Record<TaskKind, QueueKey> = {
  notification: 'notifications',
  refund: 'refunds',
  payment: 'payments',
  'hold-expiry': 'lifecycle',
  'change-expiry': 'lifecycle',
};
export const JOB_OPTIONS = {
  attempts: 1,
  removeOnComplete: { age: 86_400, count: 1000 },
  removeOnFail: { age: 7 * 86_400, count: 1000 },
};

/** No import-time connections; only the standalone relay needs queue producers. */
export function createTaskProducer(url: string, prefix = QUILL_REDIS_PREFIX) {
  const connection = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    commandTimeout: 3000,
    enableOfflineQueue: false,
  });
  connection.on('error', (error) =>
    logger.error('queue.producer_error', { error }),
  );
  const queues = Object.fromEntries(
    Object.entries(QUEUE_NAMES).map(([key, name]) => {
      const queue = new Queue(name, {
        connection,
        prefix,
        defaultJobOptions: JOB_OPTIONS,
      });
      queue.on('error', (error) =>
        logger.error('queue.producer_error', { queue: name, error }),
      );
      return [key, queue];
    }),
  ) as Record<QueueKey, Queue>;
  return {
    connection,
    queues,
    async publish(task: Task) {
      const queueKey = queueForTask[task.kind as TaskKind];
      if (!queueKey)
        throw new Error(ERROR_MESSAGES.UNKNOWN_BACKGROUND_TASK_KIND);
      // A slow or paused consumer is not publication loss. Reuse a live job so
      // visibility recovery cannot multiply the backlog every minute.
      if (task.dispatchVersion > 1) {
        const previousVersion = task.dispatchVersion - 1;
        const previous = await queues[queueKey].getJob(
          `task-${task.id}-g${task.generation}-d${previousVersion}`,
        );
        if (
          previous &&
          [
            'waiting',
            'delayed',
            'active',
            'prioritized',
            'waiting-children',
          ].includes(await previous.getState())
        )
          return previousVersion;
      }
      const data: TaskJob = {
        taskId: task.id,
        generation: task.generation,
        payloadVersion: 1,
      };
      await queues[queueKey].add(task.kind, data, {
        ...JOB_OPTIONS,
        jobId: `task-${task.id}-g${task.generation}-d${task.dispatchVersion}`,
        delay: Math.max(0, task.availableAt.getTime() - Date.now()),
      });
      return task.dispatchVersion;
    },
    async close() {
      connection.disconnect(); // also interrupts initialization if Redis is down
      await Promise.allSettled(
        Object.values(queues).map((queue) => queue.close()),
      );
    },
  };
}
export type TaskProducer = ReturnType<typeof createTaskProducer>;

export async function dispatchTasks(
  producer: Pick<TaskProducer, 'publish'>,
): Promise<number> {
  const tasks = await claimDispatchBatch();
  // Bound fan-out so a Redis outage cannot hold hundreds of sequential timeouts.
  let published = 0;
  for (let offset = 0; offset < tasks.length; offset += 10) {
    await Promise.all(
      tasks.slice(offset, offset + 10).map(async (task) => {
        try {
          const version = await producer.publish(task);
          await acknowledgeDispatch(task, version);
          published++;
        } catch (error) {
          logger.error('queue.enqueue_failed', {
            taskId: task.id,
            kind: task.kind,
            error,
          });
          // Publication lease expires automatically; attempts and domain state stay intact.
        }
      }),
    );
  }
  return published;
}
