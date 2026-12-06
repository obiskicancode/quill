import { readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const heartbeatPath = () =>
  process.env.WORKER_HEARTBEAT_PATH ??
  path.join(tmpdir(), 'quill-worker-heartbeat.json');
export async function recordWorkerHeartbeat(at = Date.now()): Promise<void> {
  const target = heartbeatPath();
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify({ completedAt: at }), { mode: 0o600 });
  await rename(temp, target);
}
export async function assertWorkerHealthy(now = Date.now()): Promise<void> {
  const interval = Number(process.env.LIFECYCLE_INTERVAL_MS ?? 60_000);
  const { completedAt } = JSON.parse(
    await readFile(heartbeatPath(), 'utf8'),
  ) as { completedAt: number };
  if (
    !Number.isFinite(interval) ||
    !Number.isFinite(completedAt) ||
    completedAt > now + 5000 ||
    now - completedAt > Math.max(interval * 3, 90_000)
  )
    throw new Error('Lifecycle worker has no recent completed batch');
}
