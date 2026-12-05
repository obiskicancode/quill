import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { runJobs } from '../lib/workers/jobs';
import { withLifecycleLock } from '../lib/workers/lock';
import { lifecycleInterval, runWorkerLoop } from '../lib/workers/loop';

test('worker validates interval configuration', () => {
  assert.equal(lifecycleInterval(undefined), 60_000);
  assert.equal(lifecycleInterval('1000'), 1000);
  for (const value of ['', '0', '-1', '1.5', 'NaN', 'Infinity', '2147483648'])
    assert.throws(() => lifecycleInterval(value), /LIFECYCLE_INTERVAL_MS/);
});

test('worker retries failures sequentially and finishes active work on shutdown', async () => {
  const controller = new AbortController();
  let calls = 0;
  let active = 0;
  let failures = 0;
  let finished = false;
  await runWorkerLoop({
    signal: controller.signal,
    intervalMs: 1,
    async run() {
      assert.equal(active++, 0);
      calls++;
      try {
        await delay(5);
        if (calls === 1) throw new Error('temporary failure');
        controller.abort();
        await delay(5);
        finished = true;
      } finally {
        active--;
      }
    },
    onError() {
      failures++;
    },
  });
  assert.equal(calls, 2);
  assert.equal(failures, 1);
  assert.equal(finished, true);
});

test('shutdown wakes an idle worker without waiting for its interval', async () => {
  const controller = new AbortController();
  await runWorkerLoop({
    signal: controller.signal,
    intervalMs: 60_000,
    async run() {
      setTimeout(() => controller.abort(), 5);
    },
    onError(error) {
      throw error;
    },
  });
});

test('an already stopped worker never starts work', async () => {
  await runWorkerLoop({
    signal: AbortSignal.abort(),
    intervalMs: 1,
    async run() {
      assert.fail('started work after shutdown');
    },
    onError(error) {
      throw error;
    },
  });
});

test('a failed task does not prevent independent lifecycle tasks from running', async () => {
  const calls: string[] = [];
  await assert.rejects(
    runJobs({
      async holds() {
        calls.push('holds');
        throw new Error('unavailable');
      },
      async refunds() {
        calls.push('refunds');
        return 2;
      },
      async notifications() {
        calls.push('notifications');
        return 3;
      },
    }),
    AggregateError,
  );
  assert.deepEqual(calls, ['holds', 'refunds', 'notifications']);
});

test('shutdown skips tasks after the current task finishes', async () => {
  const controller = new AbortController();
  const counts = await runJobs(
    {
      async holds() {
        controller.abort();
        return 1;
      },
      async refunds() {
        assert.fail('started another task');
      },
    },
    controller.signal,
  );
  assert.deepEqual(counts, { holds: 1 });
});

test('busy database lock skips work, acquired lock releases even after failure', async () => {
  const queries: string[] = [];
  let acquired = false;
  const client = {
    query: async (sql: string) => {
      queries.push(sql);
      return { rows: [{ acquired }] };
    },
  } as unknown as Parameters<typeof withLifecycleLock>[0];
  assert.equal(
    await withLifecycleLock(client, async () => assert.fail('lock busy')),
    false,
  );
  assert.equal(queries.length, 1);
  acquired = true;
  await assert.rejects(
    withLifecycleLock(client, async () => {
      throw new Error('failed batch');
    }),
    /failed batch/,
  );
  assert.match(queries[2], /pg_advisory_unlock/);
});

test(
  'standalone entry point imports outside Next.js and shuts down after a connection failure',
  { timeout: 60_000 },
  async () => {
    // A refused local port exercises startup and retry handling without touching bookings.
    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT;
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', 'scripts/lifecycle-worker.ts'],
      {
        cwd: process.cwd(),
        env: {
          ...childEnv,
          DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
          LIFECYCLE_INTERVAL_MS: '60000',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let output = '';
    let errors = '';
    child.stdout.on('data', (chunk) => {
      output += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      errors += String(chunk);
      if (errors.includes('lifecycle.job_failed')) child.kill('SIGTERM');
    });
    const timeout = setTimeout(() => child.kill('SIGKILL'), 45_000);
    try {
      const [code, signal] = await once(child, 'exit');
      assert.equal(signal, null, errors);
      assert.equal(code, 0, errors);
      assert.match(errors, /lifecycle.job_failed/);
      assert.match(output, /lifecycle.worker_stopping/);
      assert.match(output, /lifecycle.worker_stopped/);
    } finally {
      clearTimeout(timeout);
      if (child.exitCode === null && child.signalCode === null)
        child.kill('SIGKILL');
    }
  },
);
