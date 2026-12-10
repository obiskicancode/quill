import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import Redis from 'ioredis';

import { testConfig } from '@/config/testing';

import { createTaskProducer } from '../lib/workers/producer';
import {
  queueConcurrency,
  runQueueWorkers,
  type QueueHandlers,
} from '../lib/workers/queue';
import type { Task } from '../lib/workers/tasks';

const url = testConfig.REDIS_TEST_URL;
async function waitFor(check: () => boolean | Promise<boolean>) {
  const deadline = Date.now() + 20_000;
  while (!(await check())) {
    assert.ok(Date.now() < deadline, 'Timed out waiting for queue processing');
    await delay(25);
  }
}
function task(kind: string): Task {
  return {
    id: randomUUID(),
    kind,
    recordId: randomUUID(),
    payloadVersion: 1,
    generation: 1,
    dispatchVersion: 1,
    state: 'pending',
    attempts: 0,
    failures: 0,
    lastError: null,
    availableAt: new Date(),
    leaseToken: null,
    leaseExpiresAt: null,
    dispatchToken: null,
    dispatchExpiresAt: null,
    publishedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

test('queue concurrency rejects invalid configuration', () => {
  const previous = process.env.WORKER_REFUNDS_CONCURRENCY;
  try {
    process.env.WORKER_REFUNDS_CONCURRENCY = '0';
    assert.throws(() => queueConcurrency('refunds'));
    process.env.WORKER_REFUNDS_CONCURRENCY = '2';
    assert.equal(queueConcurrency('refunds'), 2);
  } finally {
    if (previous === undefined) delete process.env.WORKER_REFUNDS_CONCURRENCY;
    else process.env.WORKER_REFUNDS_CONCURRENCY = previous;
  }
});

test(
  'the default queue keys use the Quill namespace',
  { skip: !url },
  async () => {
    const producer = createTaskProducer(url!);
    try {
      await Promise.all(
        Object.values(producer.queues).map((queue) => queue.waitUntilReady()),
      );
      assert.equal(
        producer.queues.notifications.toKey('wait'),
        'quill:quill-notifications:wait',
      );
    } finally {
      await producer.close();
    }
  },
);

test(
  'independent queues deliver during a slow sweep and drain active work on shutdown',
  {
    skip: !url,
    timeout: 30_000,
  },
  async () => {
    const prefix = `quill:test-${randomUUID()}`;
    const producer = createTaskProducer(url!, prefix);
    const controller = new AbortController();
    let healthUrl = '';
    let databaseAvailable = true;
    let sweepStarted = false;
    let sweepFinished = false;
    let notifications = 0,
      refunds = 0,
      payments = 0,
      databaseChecks = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handlers: QueueHandlers = {
      lifecycle: async () => {
        sweepStarted = true;
        await gate;
        sweepFinished = true;
      },
      notifications: async () => {
        notifications++;
      },
      refunds: async () => {
        refunds++;
      },
      payments: async () => {
        payments++;
      },
    };
    const runner = runQueueWorkers({
      healthPort: 0,
      onHealthListening: (url) => {
        healthUrl = url;
      },
      signal: controller.signal,
      intervalMs: 60_000,
      handlers,
      url,
      prefix,
      relay: async () => {},
      checkDatabase: async () => {
        databaseChecks++;
        if (!databaseAvailable) throw new Error('Database unavailable');
      },
    });
    try {
      await waitFor(() => sweepStarted);
      await Promise.all([
        producer.publish(task('notification')),
        producer.publish(task('refund')),
        producer.publish(task('payment')),
      ]);
      await waitFor(
        () => notifications === 1 && refunds === 1 && payments === 1,
      );
      assert.equal(sweepFinished, false);
      await waitFor(async () => (await fetch(healthUrl + '/ready')).ok);
      assert.ok(databaseChecks > 0);
      databaseAvailable = false;
      assert.equal((await fetch(healthUrl + '/ready')).status, 503);
      assert.equal((await fetch(healthUrl + '/live')).status, 200);
      databaseAvailable = true;
      assert.equal((await fetch(healthUrl + '/ready')).status, 200);
      controller.abort();
      assert.equal((await fetch(healthUrl + '/ready')).status, 503);
      assert.equal((await fetch(healthUrl + '/live')).status, 200);
      let drained = false;
      void runner.then(() => {
        drained = true;
      });
      await delay(75);
      assert.equal(drained, false);
      release();
      await runner;
      assert.equal(sweepFinished, true);
    } finally {
      release();
      controller.abort();
      await runner;
      await Promise.all(
        Object.values(producer.queues).map((queue) =>
          queue.obliterate({ force: true }),
        ),
      );
      await producer.close();
    }
  },
);

test(
  'queue metadata and maintenance scheduling recover after Redis loss',
  { skip: !url, timeout: 30_000 },
  async () => {
    const prefix = `quill:test-${randomUUID()}`;
    const producer = createTaskProducer(url!, prefix);
    const controller = new AbortController();
    const handlers: QueueHandlers = {
      notifications: async () => {},
      refunds: async () => {},
      payments: async () => {},
      lifecycle: async () => {},
    };
    const runner = runQueueWorkers({
      healthPort: 0,
      signal: controller.signal,
      intervalMs: 60_000,
      handlers,
      url,
      prefix,
      relay: async () => {},
      checkDatabase: async () => {},
    });
    try {
      await waitFor(
        async () =>
          (await producer.queues.lifecycle.getGlobalConcurrency()) === 1,
      );
      await producer.queues.lifecycle.removeJobScheduler('maintenance-v1');
      await producer.queues.lifecycle.removeGlobalConcurrency();
      await producer.connection.del(`${prefix}:quill-worker-config-v1`);
      await waitFor(
        async () =>
          (await producer.queues.lifecycle.getGlobalConcurrency()) === 1 &&
          Boolean(
            await producer.queues.lifecycle.getJobScheduler('maintenance-v1'),
          ),
      );
    } finally {
      controller.abort();
      await runner;
      await Promise.all(
        Object.values(producer.queues).map((queue) =>
          queue.obliterate({ force: true }),
        ),
      );
      await producer.close();
    }
  },
);

test(
  'publication IDs deduplicate replay but allow a new generation',
  { skip: !url },
  async () => {
    const producer = createTaskProducer(url!, `quill:test-${randomUUID()}`);
    const item = task('notification');
    try {
      await producer.publish(item);
      await producer.publish(item);
      assert.equal(await producer.queues.notifications.getWaitingCount(), 1);
      await producer.publish({ ...item, generation: 2, dispatchVersion: 2 });
      assert.equal(await producer.queues.notifications.getWaitingCount(), 2);
    } finally {
      await Promise.all(
        Object.values(producer.queues).map((queue) =>
          queue.obliterate({ force: true }),
        ),
      );
      await producer.close();
    }
  },
);

test(
  'Redis rate limits expire atomically under concurrent requests',
  { skip: !url },
  async () => {
    const { config } = await import('../config');
    const previous = config.REDIS.URL;
    config.REDIS.URL = url;
    const { rateLimit, closeRateLimitRedis } =
      await import('../lib/rate-limit');
    const key = `test-${randomUUID()}`;
    const client = new Redis(url!);
    try {
      assert.deepEqual(await rateLimit(key, 2, 500), {
        allowed: true,
        remaining: 1,
      });
      const results = await Promise.all(
        Array.from({ length: 8 }, () => rateLimit(key, 2, 500)),
      );
      assert.equal(results.filter((result) => result.allowed).length, 1);
      assert.ok((await client.pttl(`quill:rl:${key}`)) > 0);
      await delay(550);
      assert.equal((await rateLimit(key, 2, 500)).allowed, true);
    } finally {
      await client.del(`quill:rl:${key}`);
      client.disconnect();
      closeRateLimitRedis();
      config.REDIS.URL = previous;
    }
  },
);
