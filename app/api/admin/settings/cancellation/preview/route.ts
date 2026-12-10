import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  calculateCancellationWorkedExample,
  checkPolicyTextContradictions,
} from '@/lib/settings/worked-examples';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: {
    policyType?:
      'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom';
    freeCancellationHours?: number;
    refundBpsAfterWindow?: number;
    refundPolicyText?: string | null;
  } = {};

  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_INPUT, undefined, {
      noCache: true,
    });
  }

  const policyType = body.policyType || 'moderate';
  const freeCancellationHours = Number(body.freeCancellationHours ?? 48);
  const refundBpsAfterWindow = Number(body.refundBpsAfterWindow ?? 0);

  const worked = calculateCancellationWorkedExample({
    policyType,
    freeCancellationHours,
    refundBpsAfterWindow,
  });

  const contradictionWarning = checkPolicyTextContradictions(
    body.refundPolicyText,
    freeCancellationHours,
    refundBpsAfterWindow,
  );

  return apiOk(
    {
      worked,
      contradictionWarning,
    },
    { noCache: true },
  );
}
