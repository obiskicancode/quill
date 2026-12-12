import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import {
  getActivePaymentProviderId,
  isPaymentProviderAvailable,
} from '@/lib/payments';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: { provider?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  let activeProvider;
  try {
    activeProvider = getActivePaymentProviderId();
  } catch {
    return apiFail(
      400,
      ERROR_MESSAGES.UNSUPPORTED_PAYMENT_PROVIDER_2,
      undefined,
      {
        noCache: true,
      },
    );
  }
  const provider = body?.provider || activeProvider;
  if (provider !== activeProvider || !isPaymentProviderAvailable())
    return apiFail(400, ERROR_MESSAGES.PAYMENT_SETUP_INCOMPLETE, undefined, {
      noCache: true,
    });

  if (provider === 'paystack') {
    const secretKey = config.PAYMENT.PAYSTACK.SECRET_KEY?.trim();
    if (!secretKey) {
      return apiFail(
        400,
        ERROR_MESSAGES.PAYSTACK_KEY_MISSING,
        { provider: 'paystack', connected: false },
        { noCache: true },
      );
    }

    try {
      // Read-only authenticated balance request.
      const res = await fetch(`${config.PAYMENT.PAYSTACK.BASE_URL}/balance`, {
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10_000),
      });

      if (res.status === 401) {
        return apiFail(
          400,
          ERROR_MESSAGES.PAYSTACK_KEY_REJECTED,
          {
            provider: 'paystack',
            connected: false,
          },
          { noCache: true },
        );
      }

      if (!res.ok || !(await res.json().catch(() => null))?.status)
        return apiFail(
          502,
          ERROR_MESSAGES.PAYMENT_RESPONSE_UNEXPECTED,
          undefined,
          { noCache: true },
        );

      const isLive = secretKey.startsWith('sk_live_');
      return apiOk(
        {
          ok: true,
          provider: 'paystack',
          mode: isLive ? 'live' : 'test',
          message: `Paystack connection verified successfully (${isLive ? 'Live' : 'Test'} mode).`,
        },
        { noCache: true },
      );
    } catch (error) {
      logger.error('api.request_failed', {
        error: error,
        route: '/api/admin/settings/payments/test-connection',
        operation: 'POST',
      });

      return apiFail(
        500,
        ERROR_MESSAGES.FAILED_TO_CONNECT_TO_PAYSTACK_VERIFICATION_ENDPOINT,
        {
          provider: 'paystack',
          connected: false,
        },
        { noCache: true },
      );
    }
  }

  return apiFail(400, ERROR_MESSAGES.PAYMENT_TEST_UNAVAILABLE, undefined, {
    noCache: true,
  });
}
