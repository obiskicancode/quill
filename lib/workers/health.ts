import { readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const heartbeatPath = () =>
  process.env.WORKER_HEARTBEAT_PATH ??
  path.join(tmpdir(), 'quill-worker-heartbeat.json');
let writing: Promise<void> = Promise.resolve();
export function recordWorkerHeartbeat(at = Date.now()): Promise<void> {
  const target = heartbeatPath();
  const operation = writing
    .catch(() => {})
    .then(() => writeHeartbeat(target, at));
  writing = operation;
  return operation;
}
async function writeHeartbeat(target: string, at: number): Promise<void> {
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify({ completedAt: at }), { mode: 0o600 });
  await rename(temp, target);
}
export async function assertWorkerHealthy(now = Date.now()): Promise<void> {
  const interval = 30_000;
  const { completedAt } = JSON.parse(
    await readFile(heartbeatPath(), 'utf8'),
  ) as {
    completedAt: number;
  };
  if (
    !Number.isFinite(interval) ||
    !Number.isFinite(completedAt) ||
    completedAt > now + 5000 ||
    now - completedAt > Math.max(interval * 3, 90_000)
  )
    throw new Error('Worker has no recent readiness heartbeat');
}
