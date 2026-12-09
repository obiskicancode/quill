import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { reorderBankAccounts } from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { assertBankAccountStepUp } from '@/lib/settings/step-up';
import { ReorderSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.payments.manage',
  });
  if (!guard.ok) return guard.response;

  const parsed = ReorderSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return apiFail(
      400,
      ERROR_MESSAGES.EXPECTED_UNIQUE_BANK_ACCOUNT_IDS,
      undefined,
      {
        noCache: true,
      },
    );
  const stepUp = await assertBankAccountStepUp(
    guard.context,
    'Reorder',
    'Changed receiving bank account priority',
  );
  if (!stepUp.ok) return stepUp.response;
  await reorderBankAccounts(parsed.data.ids);

  return apiOk({ success: true }, { noCache: true });
}
