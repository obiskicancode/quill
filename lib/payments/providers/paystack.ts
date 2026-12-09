import { createHmac, timingSafeEqual } from 'node:crypto';

import { config } from '@/config';
import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { logger } from '@/lib/logger';

import type {
  InitializedPayment,
  PaymentInitialization,
  PaymentProviderAdapter,
  PaymentRefundInput,
  PaymentVerificationResult,
  PaymentWebhookInput,
  ProviderRefund,
  WebhookVerification,
} from '../provider';

/**
 * Paystack adapter: hosted checkout initialization, HMAC-SHA512 webhook
 * verification and refunds. Signature checks use a timing-safe comparison.
 */

const BASE_URL = config.PAYMENT.PAYSTACK.BASE_URL;
const requestTimeout = () => AbortSignal.timeout(10_000);
function refundResult(
  data: Record<string, unknown>,
  reference?: string,
): ProviderRefund {
  const state = String(data.status ?? '').replace('-', '_');
  if (
    ![
      'pending',
      'processing',
      'processed',
      'failed',
      'needs_attention',
    ].includes(state)
  )
    throw new Error(ERROR_MESSAGES.UNRECOGNIZED_REFUND_STATUS);
  const amountMinor = Number(data.amount ?? data.refund_amount);
  const result = {
    id: String(data.id ?? ''),
    reference: String(
      data.refund_reference ?? data.reference ?? reference ?? '',
    ),
    amountMinor,
    currency: String(data.currency ?? ''),
    status: state as ProviderRefund['status'],
  };
  if (
    !result.id ||
    !result.reference ||
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    !result.currency
  )
    throw new Error(ERROR_MESSAGES.INCOMPLETE_REFUND_VERIFICATION);
  return result;
}
async function fetchRefund(reference: string): Promise<ProviderRefund | null> {
  const response = await fetch(
    `${BASE_URL}/refund?reference=${encodeURIComponent(reference)}`,
    {
      signal: requestTimeout(),
      headers: {
        Authorization: `Bearer ${config.PAYMENT.PAYSTACK.SECRET_KEY}`,
      },
    },
  );
  if (response.status === 404) return null;
  const body = (await response.json()) as {
    status?: boolean;
    message?: string;
    data?: Record<string, unknown>[];
  };
  if (
    response.status === 400 &&
    /refund.*not found|invalid.*refund.*reference/i.test(body.message ?? '')
  )
    return null;
  if (!response.ok || !body.status || !body.data)
    throw new Error(ERROR_MESSAGES.REFUND_VERIFICATION_UNAVAILABLE);
  if (!Array.isArray(body.data))
    throw new Error(ERROR_MESSAGES.INVALID_REFUND_LOOKUP_RESPONSE);
  const match = body.data.find(
    (item) =>
      String(item.reference ?? item.refund_reference ?? '').toLowerCase() ===
      reference.toLowerCase(),
  );
  return match ? refundResult(match, reference) : null;
}

function signatureMatches(rawBody: string, signature: string): boolean {
  const key = config.PAYMENT.PAYSTACK.SECRET_KEY;
  if (!key || !signature) return false;
  const expected = createHmac('sha512', key).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Creates the Paystack adapter, configured only when a secret key exists. */
export function createPaystackProvider(): PaymentProviderAdapter {
  return {
    id: 'paystack',
    label: 'Paystack',

    isConfigured: () => Boolean(config.PAYMENT.PAYSTACK.SECRET_KEY?.trim()),

    async initialize(
      input: PaymentInitialization,
    ): Promise<InitializedPayment> {
      const key = config.PAYMENT.PAYSTACK.SECRET_KEY;
      if (!key) throw new Error(ERROR_MESSAGES.PAYSTACK_NOT_CONFIGURED);
      const res = await fetch(`${BASE_URL}/transaction/initialize`, {
        method: 'POST',
        signal: requestTimeout(),
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: input.email,
          currency: input.currency,
          amount: input.amountMinor,
          reference: input.reference,
          callback_url: input.callbackUrl,
          metadata: input.metadata,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string };
      } | null;
      if (!res.ok || !body?.status || !body.data?.authorization_url)
        throw new Error(
          body?.message ?? ERROR_MESSAGES.PAYMENT_PROVIDER_REJECTED,
        );
      return { redirectUrl: body.data.authorization_url };
    },

    async verifyWebhook(
      input: PaymentWebhookInput,
    ): Promise<WebhookVerification> {
      if (
        !signatureMatches(
          input.rawBody,
          input.headers.get('x-paystack-signature') ?? '',
        )
      )
        return { ok: false, reason: ERROR_CODES.WEBHOOK_INVALID_SIGNATURE };

      let payload: {
        event?: string;
        data?: {
          id?: number | string;
          reference?: string;
          status?: string;
          amount?: number;
          currency?: string;
          refund_reference?: string;
          transaction_reference?: string;
        };
      };
      try {
        payload = JSON.parse(input.rawBody);
      } catch {
        return { ok: false, reason: ERROR_CODES.WEBHOOK_INVALID_PAYLOAD };
      }
      const data = payload.data;
      if (
        !payload.event ||
        !data ||
        (!data.reference && !data.refund_reference && !data.id)
      )
        return { ok: false, reason: ERROR_CODES.WEBHOOK_INVALID_PAYLOAD };

      const isRefund = payload.event.startsWith('refund.');
      const status = isRefund
        ? 'refund'
        : payload.event === 'charge.success' && data.status === 'success'
          ? 'paid'
          : payload.event === 'charge.failed'
            ? 'failed'
            : 'ignored';
      let refund: ProviderRefund | undefined;
      if (isRefund) {
        try {
          refund = refundResult(data as Record<string, unknown>);
        } catch {
          return { ok: false, reason: ERROR_CODES.WEBHOOK_INVALID_PAYLOAD };
        }
      }
      return {
        ok: true,
        event: {
          eventId: `${payload.event}:${data.id ?? data.refund_reference ?? data.reference}`,
          type: payload.event,
          status,
          reference: String(data.refund_reference ?? data.reference ?? data.id),
          currency: String(data.currency ?? ''),
          ...(refund ? { refund } : {}),
          amountMinor: Number(data.amount ?? 0),
          payload: payload as Record<string, unknown>,
          headers: {
            signature: input.headers.get('x-paystack-signature') ?? '',
          },
        },
      };
    },

    async verifyTransaction(
      reference: string,
    ): Promise<PaymentVerificationResult | null> {
      const key = config.PAYMENT.PAYSTACK.SECRET_KEY;
      if (!key || !reference) return null;
      try {
        const res = await fetch(
          `${BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`,
          {
            signal: requestTimeout(),
            headers: { Authorization: `Bearer ${key}` },
          },
        );
        const body = (await res.json().catch(() => null)) as {
          status?: boolean;
          data?: { status?: string; amount?: number; currency?: string };
        } | null;
        if (!res.ok || !body?.status || !body.data) {
          logger.warn('payment.verification_rejected', {
            provider: 'paystack',
            reference,
            status: res.status,
          });
          return null;
        }
        const status =
          body.data.status === 'success'
            ? 'paid'
            : body.data.status === 'failed'
              ? 'failed'
              : 'pending';
        return {
          status,
          currency: String(body.data.currency ?? ''),
          amountMinor: Number(body.data.amount ?? 0),
          payload: body as Record<string, unknown>,
        };
      } catch (error) {
        logger.error('payment.verification_failed', {
          error,
          provider: 'paystack',
          reference,
        });
        return null;
      }
    },

    verifyRefund: fetchRefund,
    async refund(input: PaymentRefundInput): Promise<ProviderRefund> {
      if (!config.PAYMENT.PAYSTACK.SECRET_KEY)
        throw new Error(ERROR_MESSAGES.REFUND_PROVIDER_IS_NOT_CONFIGURED);
      // Stable reference is Paystack's idempotency key for this refund obligation.
      const existing = await fetchRefund(input.refundReference);
      if (existing) return existing;
      const response = await fetch(`${BASE_URL}/refund`, {
        method: 'POST',
        signal: requestTimeout(),
        headers: {
          Authorization: `Bearer ${config.PAYMENT.PAYSTACK.SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transaction: input.reference,
          amount: input.amountMinor,
          currency: input.currency,
          reference: input.refundReference,
        }),
      });
      const body = (await response.json()) as {
        status?: boolean;
        data?: Record<string, unknown>;
      };
      if (!response.ok || !body.status || !body.data) {
        const replay = await fetchRefund(input.refundReference);
        if (replay) return replay;
        throw new Error(ERROR_MESSAGES.REFUND_INITIATION_REJECTED);
      }
      return refundResult(body.data, input.refundReference);
    },
  };
}
