import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { Worker, type Job } from 'bullmq';
import Redis from 'ioredis';

import { ERROR_MESSAGES } from '@/constants/error-messages';

import { logger } from '../logger';
import { redisUrl } from '../redis';
import { startWorkerHealthServer } from './health';
import {
  createTaskProducer,
  JOB_OPTIONS,
  QUEUE_NAMES,
  type QueueKey,
  type TaskProducer,
} from './producer';
import type { TaskJob } from './tasks';

export type QueueHandlers = Record<
  QueueKey,
  (job: Job<TaskJob>) => Promise<unknown>
>;
const defaults: Record<QueueKey, number> = {
  notifications: 5,
  refunds: 2,
  payments: 3,
  lifecycle: 1,
};

export function queueConcurrency(key: QueueKey): number {
  const variable = `WORKER_${key.toUpperCase()}_CONCURRENCY`;
  const value = Number(process.env[variable] ?? defaults[key]);
  if (!Number.isSafeInteger(value) || value < 1 || value > 50)
    throw new Error(ERROR_MESSAGES.WORKER_CONCURRENCY_INVALID(variable));
  return value;
}

async function periodic(
  signal: AbortSignal,
  intervalMs: number,
  run: () => Promise<void>,
  event: string,
) {
  while (!signal.aborted) {
    try {
      await run();
    } catch (error) {
      logger.error(event, { error });
    }
    try {
      await delay(intervalMs, undefined, { signal });
    } catch (error) {
      if (!signal.aborted) throw error;
    }
  }
}

/** Four independent consumers; DB-owned retries; only maintenance is serialized. */
export async function runQueueWorkers(options: {
  signal: AbortSignal;
  intervalMs: number;
  handlers: QueueHandlers;
  relay: (producer: TaskProducer) => Promise<void>;
  checkDatabase: () => Promise<void>;
  healthPort?: number;
  onHealthListening?: (url: string) => void;
  url?: string;
  prefix?: string;
}): Promise<void> {
  if (options.signal.aborted) return;
  const selected = Object.keys(QUEUE_NAMES)
    .join(',')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (
    selected.some((key) => !Object.hasOwn(QUEUE_NAMES, key)) ||
    new Set(selected).size !== selected.length
  )
    throw new Error(
      ERROR_MESSAGES.WORKER_QUEUES_MUST_CONTAIN_UNIQUE_QUEUE_KEYS_NOTIFICATIONS_REFUNDS_PAYMENTS_LIFECYCLE,
    );
  const keys = selected as QueueKey[];
  const relayEnabled = process.env.WORKER_RELAY_ENABLED !== 'false';
  if (!keys.length && !relayEnabled)
    throw new Error(ERROR_MESSAGES.WORKER_HAS_NO_ENABLED_RESPONSIBILITIES);
  const producer = createTaskProducer(
    options.url ?? redisUrl(),
    options.prefix,
  );
  const workers: Worker[] = [];
  const connections: Redis[] = [];
  const controller = new AbortController();
  let resolveStop!: () => void;
  const stopping = new Promise<void>((resolve) => {
    resolveStop = resolve;
  });
  const stop = () => {
    controller.abort();
    producer.connection.disconnect();
    for (const worker of workers)
      void worker
        .pause(true)
        .catch((error) => logger.error('queue.pause_failed', { error }));
    resolveStop();
  };
  options.signal.addEventListener('abort', stop, { once: true });
  if (options.signal.aborted) stop();
  let loops: Promise<void>[] = [];
  let health: Awaited<ReturnType<typeof startWorkerHealthServer>> | undefined;
  let started = false;
  let lastRelayAt: number | undefined;
  let startupTimeout: ReturnType<typeof setTimeout> | undefined;
  try {
    health = await startWorkerHealthServer({
      signal: controller.signal,
      port: options.healthPort,
      async ready() {
        if (
          !started ||
          controller.signal.aborted ||
          !workers.every((worker) => worker.isRunning()) ||
          connections.some((connection) => connection.status !== 'ready') ||
          (relayEnabled &&
            (lastRelayAt === undefined ||
              performance.now() - lastRelayAt > 45_000))
        )
          throw new Error(ERROR_MESSAGES.WORKER_IS_NOT_READY);
        await Promise.all([
          producer.connection.ping(),
          options.checkDatabase(),
        ]);
      },
    });
    options.onHealthListening?.(health.url);
    logger.info('queue.health_listening', { url: health.url });
    const queueKeys = Object.keys(QUEUE_NAMES) as QueueKey[];
    const expectedConfiguration = JSON.stringify({
      version: 1,
      intervalMs: options.intervalMs,
      limits: queueKeys.map((key) => [key, queueConcurrency(key)]),
    });
    const configurationKey = `${options.prefix ?? 'bull'}:quill-worker-config-v1`;
    const ensureConfiguration = async (force = false) => {
      if (
        !force &&
        (await producer.connection.get(configurationKey)) ===
          expectedConfiguration
      )
        return;
      for (const key of queueKeys) {
        // Reconcile all queues even in relay-only processes, before publication.
        await producer.queues[key].setGlobalConcurrency(queueConcurrency(key));
      }
      await producer.queues.lifecycle.upsertJobScheduler(
        'maintenance-v1',
        { every: options.intervalMs },
        {
          name: 'maintenance',
          data: {},
          opts: JOB_OPTIONS,
        },
      );
      // Missing after Redis loss; expiry also repairs accidental configuration drift.
      await producer.connection.set(
        configurationKey,
        expectedConfiguration,
        'EX',
        30,
      );
    };
    const startupDeadline = new Promise<never>((_, reject) => {
      startupTimeout = setTimeout(
        () => reject(new Error(ERROR_MESSAGES.QUEUE_STARTUP_TIMED_OUT)),
        15_000,
      );
    });
    await Promise.race([ensureConfiguration(true), stopping, startupDeadline]);
    if (controller.signal.aborted) return;
    for (const key of keys) {
      const connection = new Redis(options.url ?? redisUrl(), {
        maxRetriesPerRequest: null,
        connectTimeout: 2000,
      });
      connections.push(connection);
      connection.on('error', (error) =>
        logger.error('queue.connection_error', { queue: key, error }),
      );
      const worker = new Worker(QUEUE_NAMES[key], options.handlers[key], {
        connection,
        prefix: options.prefix,
        autorun: false,
        concurrency: queueConcurrency(key),
        // Shared per-queue rate limiting protects upstreams across replicas.
        limiter: { max: queueConcurrency(key), duration: 1000 },
      });
      worker.on('error', (error) =>
        logger.error('queue.worker_error', { queue: key, error }),
      );
      worker.on('failed', (job, error) =>
        logger.error('queue.job_failed', { queue: key, jobId: job?.id, error }),
      );
      workers.push(worker);
    }
    const running = workers.map((worker) => worker.run());
    const consumers = Promise.all(running);
    await Promise.race([
      consumers,
      Promise.all(workers.map((worker) => worker.waitUntilReady())),
      stopping,
      startupDeadline,
    ]);
    clearTimeout(startupTimeout);
    if (controller.signal.aborted) return;
    started = true;
    loops = [
      periodic(
        controller.signal,
        1000,
        async () => {
          if (relayEnabled) {
            await ensureConfiguration();
            await options.relay(producer);
            lastRelayAt = performance.now();
          }
        },
        'queue.relay_failed',
      ),
      periodic(
        controller.signal,
        15_000,
        async () => {
          await ensureConfiguration();
        },
        'queue.configuration_failed',
      ),
    ];
    logger.info('queue.worker_started', {
      queues: keys,
      relayEnabled,
    });
    await Promise.race([
      ...(running.length ? [consumers] : []),
      ...loops,
      stopping,
    ]);
  } catch (error) {
    if (!options.signal.aborted) throw error;
  } finally {
    clearTimeout(startupTimeout);
    controller.abort();
    started = false;
    // Stop acquisition immediately while health still reports /ready=503 during drain.
    await Promise.allSettled(workers.map((worker) => worker.close()));
    await Promise.allSettled(loops);
    await health?.close();
    await producer.close();
    connections.forEach((connection) => connection.disconnect());
    options.signal.removeEventListener('abort', stop);
  }
}
