import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { requireStepUp } from '@/lib/auth/step-up';
import { reconcilePaymentsBulk } from '@/lib/db/repositories/payments.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp, userAgent } from '@/lib/http/request';
import { ReconcileBulkInputSchema } from '@/schemas/payments.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const guard = await guardAdminApi(request, { permission: 'payments.manage' });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  const stepUp = requireStepUp(guard.context);
  if (!stepUp.ok) return stepUp.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_BODY, undefined, {
      noCache: true,
    });
  }

  const parsed = ReconcileBulkInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || ERROR_MESSAGES.INVALID_INPUT,
      undefined,
      { noCache: true },
    );
  }

  const result = await reconcilePaymentsBulk({
    paymentIds: parsed.data.paymentIds,
    actorId: context.user.id,
    actorRole: context.role,
    ipAddress: clientIp(request),
    userAgent: userAgent(request),
    note: parsed.data.note,
  });

  return apiOk(result, { noCache: true });
}
