import { setTimeout as delay } from 'node:timers/promises';

export function lifecycleInterval(value: string | undefined): number {
  if (value === undefined) return 60_000;
  const interval = Number(value);
  if (
    !Number.isSafeInteger(interval) ||
    interval < 1000 ||
    interval > 2_147_483_647
  )
    throw new Error(
      'LIFECYCLE_INTERVAL_MS must be an integer between 1000 and 2147483647.',
    );
  return interval;
}

/** Run sequentially; stopping interrupts the wait and lets active work finish. */
export async function runWorkerLoop(options: {
  signal: AbortSignal;
  intervalMs: number;
  run: () => Promise<unknown>;
  onError: (error: unknown) => void;
}): Promise<void> {
  while (!options.signal.aborted) {
    try {
      await options.run();
    } catch (error) {
      options.onError(error);
    }
    if (options.signal.aborted) break;
    try {
      await delay(options.intervalMs, undefined, { signal: options.signal });
    } catch (error) {
      if (!options.signal.aborted) throw error;
    }
  }
}
