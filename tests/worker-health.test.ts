import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertWorkerHealthy,
  recordWorkerHeartbeat,
} from '../lib/workers/health';

test('worker health detects absent, stale and future heartbeats', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'quill-heartbeat-'));
  const before = process.env.WORKER_HEARTBEAT_PATH;
  process.env.WORKER_HEARTBEAT_PATH = path.join(dir, 'heartbeat.json');
  try {
    await assert.rejects(assertWorkerHealthy());
    await Promise.all(
      Array.from({ length: 20 }, () => recordWorkerHeartbeat(1000000)),
    );
    await assertWorkerHealthy(1000000);
    await assert.rejects(assertWorkerHealthy(2000000));
    await assert.rejects(assertWorkerHealthy(0));
  } finally {
    if (before === undefined) delete process.env.WORKER_HEARTBEAT_PATH;
    else process.env.WORKER_HEARTBEAT_PATH = before;
    await rm(dir, { recursive: true });
  }
});
