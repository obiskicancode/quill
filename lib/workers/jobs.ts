import { ERROR_MESSAGES } from '@/constants/error-messages';

import { logger } from '../logger';

/** Run the bounded maintenance repairs independently and report failures. */
export async function runJobs<T extends string>(
  jobs: Record<T, () => Promise<number>>,
): Promise<Partial<Record<T, number>>> {
  const counts: Partial<Record<T, number>> = {};
  const failures: unknown[] = [];
  for (const name of Object.keys(jobs) as T[]) {
    const startedAt = Date.now();
    logger.debug('queue.maintenance_task_started', { task: name });
    try {
      counts[name] = await jobs[name]();
      logger.debug('queue.maintenance_task_completed', {
        task: name,
        count: counts[name],
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      failures.push(error);
      logger.error('queue.maintenance_task_failed', {
        task: name,
        error: error,
      });
    }
  }
  if (failures.length > 0) {
    logger.warn('queue.maintenance_partial', counts);
    throw new AggregateError(
      failures,
      ERROR_MESSAGES.MAINTENANCE_TASKS_FAILED(failures.length),
    );
  }
  return counts;
}
