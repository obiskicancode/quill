import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

import { runJobs } from '../lib/workers/jobs';
import { maintenanceInterval } from '../lib/workers/settings';
import { unusedPort } from './support/isolated-app';

test('worker validates interval configuration', () => {
  assert.equal(maintenanceInterval(undefined), 60_000);
  assert.equal(maintenanceInterval('1000'), 1000);
  for (const value of ['', '0', '-1', '1.5', 'NaN', 'Infinity', '2147483648'])
    assert.throws(() => maintenanceInterval(value), /LIFECYCLE_INTERVAL_MS/);
});

test('a failed expiry repair does not prevent other maintenance repairs', async () => {
  const calls: string[] = [];
  await assert.rejects(
    runJobs({
      async holds() {
        calls.push('holds');
        throw new Error('unavailable');
      },
      async changes() {
        calls.push('changes');
        return 2;
      },
    }),
    AggregateError,
  );
  assert.deepEqual(calls, ['holds', 'changes']);
});

test(
  'standalone entry point fails promptly when Redis is unavailable',
  { timeout: 60_000 },
  async () => {
    // A refused local port exercises startup and retry handling without touching bookings.
    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT;
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', 'scripts/background-worker.ts'],
      {
        cwd: process.cwd(),
        env: {
          ...childEnv,
          DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
          REDIS_URL: 'redis://127.0.0.1:1',
          LIFECYCLE_INTERVAL_MS: '60000',
          WORKER_HEALTH_PORT: String(await unusedPort()),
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
    });
    const timeout = setTimeout(() => child.kill('SIGKILL'), 45_000);
    try {
      const [code, signal] = await once(child, 'exit');
      assert.equal(signal, null, errors);
      assert.equal(code, 1, errors);
      assert.match(errors, /queue.producer_error/);
      assert.match(errors, /queue.worker_failed/);
      assert.match(output, /queue.worker_stopped/);
    } finally {
      clearTimeout(timeout);
      if (child.exitCode === null && child.signalCode === null)
        child.kill('SIGKILL');
    }
  },
);
