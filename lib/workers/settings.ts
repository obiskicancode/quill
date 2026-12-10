import { ERROR_MESSAGES } from '@/constants/error-messages';

export function maintenanceInterval(value: string | undefined): number {
  if (value === undefined) return 60_000;
  const interval = Number(value);
  if (
    !Number.isSafeInteger(interval) ||
    interval < 1000 ||
    interval > 2_147_483_647
  )
    throw new Error(
      ERROR_MESSAGES.LIFECYCLE_INTERVAL_MS_MUST_BE_AN_INTEGER_BETWEEN_1000_AND_2147483647,
    );
  return interval;
}
