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
    return apiFail(400, 'Invalid JSON payload', undefined, { noCache: true });
  }
  const parsed = BankAccountUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || 'Validation error',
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
    return apiFail(404, 'Bank account not found', undefined, { noCache: true });
  if (result.kind === 'last-active')
    return apiFail(
      400,
      'Cannot deactivate this account. At least one active bank account is required while bank transfer is an accepted payment method.',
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
    return apiFail(404, 'Bank account not found', undefined, { noCache: true });
  if (result.kind === 'last-active')
    return apiFail(
      400,
      'Cannot delete this account. At least one active bank account is required while bank transfer is an accepted payment method.',
      undefined,
      { noCache: true },
    );
  if (result.kind === 'step-up') return result.response;
  return apiOk(result.account, { noCache: true });
}
