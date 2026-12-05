import { logger } from '../logger';

/** Keep independent jobs running after a failure and report a partial batch. */
export async function runJobs<T extends string>(
  jobs: Record<T, () => Promise<number>>,
  signal?: AbortSignal,
): Promise<Partial<Record<T, number>>> {
  const counts: Partial<Record<T, number>> = {};
  const failures: unknown[] = [];
  for (const name of Object.keys(jobs) as T[]) {
    if (signal?.aborted) break;
    const startedAt = Date.now();
    logger.debug('lifecycle.task_started', { task: name });
    try {
      counts[name] = await jobs[name]();
      logger.debug('lifecycle.task_completed', {
        task: name,
        count: counts[name],
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      failures.push(error);
      logger.error('lifecycle.task_failed', {
        task: name,
        error: error,
      });
    }
  }
  if (failures.length > 0) {
    logger.warn('lifecycle.batch_partial', counts);
    throw new AggregateError(
      failures,
      `${failures.length} lifecycle task(s) failed`,
    );
  }
  return counts;
}
