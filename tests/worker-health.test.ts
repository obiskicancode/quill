import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import {
  assertWorkerReady,
  startWorkerHealthServer,
  workerHealthPort,
} from '../lib/workers/health';

test('health server separates liveness from readiness and rejects draining workers', async () => {
  const controller = new AbortController();
  let started = false;
  let dependencyAvailable = true;
  let checks = 0;
  const health = await startWorkerHealthServer({
    signal: controller.signal,
    port: 0,
    async ready() {
      checks++;
      if (!started || !dependencyAvailable)
        throw new Error('private dependency details');
    },
  });
  const previousPort = process.env.WORKER_HEALTH_PORT;
  process.env.WORKER_HEALTH_PORT = new URL(health.url).port;
  const status = async (path: string) =>
    (await fetch(health.url + path)).status;
  try {
    assert.equal(new URL(health.url).hostname, '127.0.0.1');
    assert.equal(await status('/live'), 200);
    assert.equal(checks, 0);
    assert.equal(await status('/ready'), 503);
    await assert.rejects(assertWorkerReady());
    started = true;
    assert.equal(await status('/ready'), 200);
    await assertWorkerReady();
    dependencyAvailable = false;
    const failed = await fetch(health.url + '/ready');
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), { status: 'not_ready' });
    dependencyAvailable = true;
    assert.equal(await status('/ready'), 200);
    controller.abort();
    const before = checks;
    assert.equal(await status('/ready'), 503);
    assert.equal(
      checks,
      before,
      'draining workers must not start dependency checks',
    );
    assert.equal(await status('/live'), 200);
    assert.equal(await status('/missing'), 404);
    assert.equal(
      (await fetch(health.url + '/ready', { method: 'POST' })).status,
      405,
    );
  } finally {
    await health.close();
    if (previousPort === undefined) delete process.env.WORKER_HEALTH_PORT;
    else process.env.WORKER_HEALTH_PORT = previousPort;
  }
  await assert.rejects(fetch(health.url + '/live'));
});

test('readiness probes are bounded, coalesced, and never reuse stale success', async () => {
  const controller = new AbortController();
  let release!: () => void;
  let checks = 0;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const health = await startWorkerHealthServer({
    signal: controller.signal,
    port: 0,
    timeoutMs: 40,
    async ready() {
      checks++;
      await gate;
    },
  });
  try {
    const startedAt = performance.now();
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => fetch(health.url + '/ready')),
    );
    assert.ok(responses.every((response) => response.status === 503));
    assert.ok(performance.now() - startedAt < 2000);
    assert.equal(checks, 1);
    assert.equal((await fetch(health.url + '/ready')).status, 503);
    assert.equal(
      checks,
      1,
      'a timed-out dependency must not accumulate parallel checks',
    );
    release();
    await delay(10);
    assert.equal((await fetch(health.url + '/ready')).status, 200);
    assert.equal(
      checks,
      2,
      'each new probe must verify current dependency state',
    );
  } finally {
    release();
    await health.close();
  }
});

test('health bind failures are surfaced and port configuration is validated', async () => {
  const controller = new AbortController();
  const health = await startWorkerHealthServer({
    signal: controller.signal,
    port: 0,
    ready: async () => {},
  });
  try {
    await assert.rejects(
      startWorkerHealthServer({
        signal: controller.signal,
        port: Number(new URL(health.url).port),
        ready: async () => {},
      }),
      { code: 'EADDRINUSE' },
    );
  } finally {
    await health.close();
  }
  const previous = process.env.WORKER_HEALTH_PORT;
  try {
    delete process.env.WORKER_HEALTH_PORT;
    assert.equal(workerHealthPort(), 9091);
    for (const value of ['', '0', '-1', '65536', '1.2', 'NaN']) {
      process.env.WORKER_HEALTH_PORT = value;
      assert.throws(workerHealthPort, /WORKER_HEALTH_PORT/);
    }
  } finally {
    if (previous === undefined) delete process.env.WORKER_HEALTH_PORT;
    else process.env.WORKER_HEALTH_PORT = previous;
  }
});
