/**
 * PostgreSQL error helpers shared by booking/database code. Detects an
 * exclusion-constraint violation (SQLSTATE `23P01`), the signal used for
 * overlapping date-range booking conflicts. Checks both the error and its
 * `cause`, since drivers and wrappers sometimes nest the code.
 */

import { ERROR_CODES } from '@/constants/error-codes';

export function isExclusionViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  if (code === ERROR_CODES.DB_EXCLUSION_VIOLATION) return true;
  const cause = (error as { cause?: unknown }).cause;
  return Boolean(
    cause &&
    typeof cause === 'object' &&
    (cause as { code?: unknown }).code === ERROR_CODES.DB_EXCLUSION_VIOLATION,
  );
}
