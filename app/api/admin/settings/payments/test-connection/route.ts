import { config } from '@/config';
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
  // Can be called by owner or manager viewing payment settings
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

  const provider = body?.provider || getActivePaymentProviderId();
  if (
    provider !== getActivePaymentProviderId() ||
    !isPaymentProviderAvailable()
  )
    return apiFail(
      400,
      'The configured payment adapter is unavailable or missing credentials.',
      undefined,
      { noCache: true },
    );

  if (provider === 'paystack') {
    const secretKey = config.PAYMENT.SECRET_KEY?.trim();
    if (!secretKey) {
      return apiFail(
        400,
        'Paystack is not configured. Environment variable PAYSTACK_SECRET_KEY or PAYMENT_PROVIDER_SECRET_KEY is missing.',
        { provider: 'paystack', connected: false },
        { noCache: true },
      );
    }

    try {
      // Safe verification call to Paystack's status endpoint
      const res = await fetch(
        'https://api.paystack.co/transaction/verify/test_connection_ping',
        {
          headers: { Authorization: `Bearer ${secretKey}` },
          signal: AbortSignal.timeout(10_000),
        },
      );

      // 400 or 404 indicates authenticated call reached Paystack and rejected dummy reference (means credentials are valid)
      // 401 indicates invalid key
      if (res.status === 401) {
        return apiFail(
          400,
          'Paystack rejected credentials (unauthorized). Check PAYSTACK_SECRET_KEY.',
          {
            provider: 'paystack',
            connected: false,
          },
          { noCache: true },
        );
      }

      if (![400, 404].includes(res.status))
        return apiFail(
          502,
          'The provider did not return the expected verification response.',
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
        'Failed to connect to Paystack verification endpoint.',
        {
          provider: 'paystack',
          connected: false,
        },
        { noCache: true },
      );
    }
  }

  return apiFail(
    400,
    'Connection testing is unavailable for this payment adapter.',
    undefined,
    { noCache: true },
  );
}
