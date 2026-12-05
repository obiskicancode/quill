import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from 'pg';

import { withLifecycleLock } from '../lib/workers/lock';

test('PostgreSQL excludes a second worker and releases locks after a failed batch', async (t) => {
  const connectionString =
    process.env.WORKER_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (
    !connectionString ||
    (!process.env.WORKER_TEST_DATABASE_URL &&
      !['localhost', '127.0.0.1', '[::1]'].includes(
        new URL(connectionString).hostname,
      ))
  ) {
    t.skip('Set WORKER_TEST_DATABASE_URL or a local DATABASE_URL');
    return;
  }
  // Only advisory locks are used: no application data is read or changed.
  const first = new Client({ connectionString, connectionTimeoutMillis: 2000 });
  const second = new Client({
    connectionString,
    connectionTimeoutMillis: 2000,
  });
  try {
    await first.connect();
    await second.connect();
    assert.equal(
      await withLifecycleLock(first, async () => {
        assert.equal(
          await withLifecycleLock(second, async () =>
            assert.fail('overlapping worker'),
          ),
          false,
        );
      }),
      true,
    );
    assert.equal(await withLifecycleLock(second, async () => {}), true);
    await assert.rejects(
      withLifecycleLock(first, async () => {
        throw new Error('batch failed');
      }),
      /batch failed/,
    );
    assert.equal(await withLifecycleLock(second, async () => {}), true);
  } finally {
    await Promise.all([first.end(), second.end()]);
  }
});
