import { logStructured } from '../observability';

/** Keep independent jobs running after a failure and report a partial batch. */
export async function runJobs<T extends string>(
  jobs: Record<T, () => Promise<number>>,
  signal?: AbortSignal,
): Promise<Partial<Record<T, number>>> {
  const counts: Partial<Record<T, number>> = {};
  const failures: unknown[] = [];
  for (const name of Object.keys(jobs) as T[]) {
    if (signal?.aborted) break;
    try {
      counts[name] = await jobs[name]();
    } catch (error) {
      failures.push(error);
      logStructured(
        'lifecycle.task_failed',
        {
          task: name,
          error: error instanceof Error ? error.message : String(error),
        },
        'error',
      );
    }
  }
  if (failures.length > 0) {
    logStructured('lifecycle.batch_partial', counts, 'warn');
    throw new AggregateError(
      failures,
      failures.length + ' lifecycle task(s) failed',
    );
  }
  return counts;
}
