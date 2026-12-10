import { eq } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { staffUsers } from '@/db/schema';
import type { AdminContext } from '@/lib/auth/session';
import { requireStepUp, type StepUpCheckResult } from '@/lib/auth/step-up';
import { logger } from '@/lib/logger';
import { sendSecurityAlertEmail } from '@/lib/mail';

/**
 * Validates step-up session and sends alert email to all owners on bank account changes.
 */
export async function assertBankAccountStepUp(
  context: AdminContext,
  action: string,
  details: string,
  ipAddress?: string | null,
  executor: Pick<typeof db, 'select' | 'insert'> = db,
): Promise<StepUpCheckResult> {
  const check = requireStepUp(context);
  if (!check.ok) return check;

  try {
    const owners = await executor
      .select({ email: staffUsers.email })
      .from(staffUsers)
      .where(eq(staffUsers.role, 'owner'));

    const ownerEmails = owners.map((o) => o.email).filter(Boolean);
    if (ownerEmails.length > 0) {
      await sendSecurityAlertEmail(
        {
          toOwnerEmails: ownerEmails,
          action: `Bank account modified (${action}): ${details}`,
          targetStaffName: 'Hotel Receiving Bank Accounts',
          actorName: `${context.user.firstName} ${context.user.lastName}`,
          ipAddress,
        },
        executor,
      );
    }
  } catch (err) {
    if (executor !== db) throw err;
    logger.error(
      ERROR_MESSAGES.FAILED_TO_NOTIFY_OWNERS_OF_BANK_ACCOUNT_MODIFICATION,
      {
        error: err,
      },
    );
  }

  return { ok: true };
}
