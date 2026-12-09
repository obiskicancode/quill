import crypto from 'node:crypto';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { recordAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createBankAccount,
  listBankAccounts,
} from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp, userAgent } from '@/lib/http/request';
import { logger } from '@/lib/logger';
import { assertBankAccountStepUp } from '@/lib/settings/step-up';
import { BankAccountInputSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  // Owner and manager can view bank accounts
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const accounts = await listBankAccounts(false);
  accounts.sort((a, b) => a.sortOrder - b.sortOrder);

  return apiOk(accounts, { noCache: true });
}

export async function POST(request: Request) {
  // Owner only can modify bank accounts
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.payments.manage',
  });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_PAYLOAD, undefined, {
      noCache: true,
    });
  }

  const parsed = BankAccountInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
      {
        errors: parsed.error.format(),
      },
      { noCache: true },
    );
  }

  const stepUpCheck = await assertBankAccountStepUp(
    context,
    'Create',
    `Added ${parsed.data.bankName} - ${parsed.data.accountNumber.slice(-4)}`,
    clientIp(request),
  );
  if (!stepUpCheck.ok) return stepUpCheck.response;

  const id = crypto.randomUUID();
  const created = await createBankAccount({
    id,
    ...parsed.data,
  });

  await recordAuditLog({
    actorId: context.user.id,
    actorRole: context.role,
    entity: 'bank_account',
    entityId: id,
    action: 'bank_account_created',
    reason: 'Added new receiving bank account',
    changes: {
      bankName: created.bankName,
      accountName: created.accountName,
      accountNumber: `******${created.accountNumber.slice(-4)}`,
      isActive: created.isActive,
    },
    ipAddress: clientIp(request),
    userAgent: userAgent(request),
  }).catch((error: unknown) => {
    logger.warn('audit.write_failed', {
      error,
      source: 'app/api/admin/bank-accounts/route.ts',
    });
  });

  return apiOk(created, { noCache: true });
}
