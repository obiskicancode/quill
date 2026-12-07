export function maintenanceInterval(value: string | undefined): number {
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
