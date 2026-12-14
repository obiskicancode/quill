import { ServiceError } from '@/app/api/services/base.service';
import { ERROR_CODES } from '@/constants/error-codes';

export class StepUpCancelledError extends Error {}

export async function runWithStepUp<T>(
  action: () => Promise<T>,
  verify: () => Promise<boolean>,
  verifyFirst = false,
): Promise<T> {
  if (verifyFirst) {
    if (!(await verify())) throw new StepUpCancelledError();
    return action();
  }

  try {
    return await action();
  } catch (error) {
    if (
      !(error instanceof ServiceError) ||
      error.body?.code !== ERROR_CODES.STEP_UP_REQUIRED
    ) {
      throw error;
    }
    if (!(await verify())) throw new StepUpCancelledError();
    return action();
  }
}
