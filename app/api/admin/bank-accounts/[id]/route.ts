import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp, userAgent } from '@/lib/http/request';
import {
  deleteAdminBankAccount,
  updateAdminBankAccount,
} from '@/lib/settings/bank-account-admin';
import { BankAccountUpdateSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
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
  const parsed = BankAccountUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
      { errors: parsed.error.format() },
      { noCache: true },
    );
  }

  const result = await updateAdminBankAccount({
    id,
    data: parsed.data,
    context,
    ipAddress: clientIp(request),
    userAgent: userAgent(request),
  });
  if (result.kind === 'missing')
    return apiFail(404, ERROR_MESSAGES.BANK_ACCOUNT_NOT_FOUND, undefined, {
      noCache: true,
    });
  if (result.kind === 'last-active')
    return apiFail(
      400,
      ERROR_MESSAGES.CANNOT_DEACTIVATE_THIS_ACCOUNT_AT_LEAST_ONE_ACTIVE_BANK_ACCOUNT_IS_REQUIRED_WHILE_BANK_TRANSFER_IS_AN,
      undefined,
      { noCache: true },
    );
  if (result.kind === 'step-up') return result.response;
  return apiOk(result.account, { noCache: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.payments.manage',
  });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  const result = await deleteAdminBankAccount({
    id,
    context,
    ipAddress: clientIp(request),
    userAgent: userAgent(request),
  });
  if (result.kind === 'missing')
    return apiFail(404, ERROR_MESSAGES.BANK_ACCOUNT_NOT_FOUND, undefined, {
      noCache: true,
    });
  if (result.kind === 'last-active')
    return apiFail(
      400,
      ERROR_MESSAGES.CANNOT_DELETE_THIS_ACCOUNT_AT_LEAST_ONE_ACTIVE_BANK_ACCOUNT_IS_REQUIRED_WHILE_BANK_TRANSFER_IS_AN_ACCEPTED,
      undefined,
      { noCache: true },
    );
  if (result.kind === 'step-up') return result.response;
  return apiOk(result.account, { noCache: true });
}
