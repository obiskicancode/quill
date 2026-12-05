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
  WebhookVerification,
} from '../provider';

/**
 * Paystack adapter: hosted checkout initialization, HMAC-SHA512 webhook
 * verification and refunds. Signature checks use a timing-safe comparison.
 */

const BASE_URL = config.PAYMENT.BASE_URL;

function signatureMatches(rawBody: string, signature: string): boolean {
  const key = config.PAYMENT.SECRET_KEY;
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

    isConfigured: () => Boolean(config.PAYMENT.SECRET_KEY),

    async initialize(
      input: PaymentInitialization,
    ): Promise<InitializedPayment> {
      const key = config.PAYMENT.SECRET_KEY;
      if (!key) throw new Error(ERROR_MESSAGES.PAYSTACK_NOT_CONFIGURED);
      const res = await fetch(`${BASE_URL}/transaction/initialize`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: input.email,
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
        };
      };
      try {
        payload = JSON.parse(input.rawBody);
      } catch {
        return { ok: false, reason: ERROR_CODES.WEBHOOK_INVALID_PAYLOAD };
      }
      const data = payload.data;
      if (!payload.event || !data?.reference)
        return { ok: false, reason: ERROR_CODES.WEBHOOK_INVALID_PAYLOAD };

      const status =
        payload.event === 'charge.success' && data.status === 'success'
          ? 'paid'
          : payload.event === 'charge.failed'
            ? 'failed'
            : 'ignored';
      return {
        ok: true,
        event: {
          eventId: String(data.id ?? `${payload.event}:${data.reference}`),
          type: payload.event,
          status,
          reference: data.reference,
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
      const key = config.PAYMENT.SECRET_KEY;
      if (!key || !reference) return null;
      try {
        const res = await fetch(
          `${BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`,
          { headers: { Authorization: `Bearer ${key}` } },
        );
        const body = (await res.json().catch(() => null)) as {
          status?: boolean;
          data?: { status?: string; amount?: number };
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

    async refund(input: PaymentRefundInput): Promise<boolean> {
      const key = config.PAYMENT.SECRET_KEY;
      if (!key || !input.reference) return false;
      try {
        const res = await fetch(`${BASE_URL}/refund`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            transaction: input.reference,
            amount: input.amountMinor,
          }),
        });
        const body = (await res.json().catch(() => null)) as {
          status?: boolean;
        } | null;
        const accepted = Boolean(res.ok && body?.status);
        if (!accepted)
          logger.warn('payment.refund_rejected', {
            provider: 'paystack',
            reference: input.reference,
            status: res.status,
          });
        return accepted;
      } catch (error) {
        logger.error('payment.refund_request_failed', {
          error,
          provider: 'paystack',
          reference: input.reference,
        });
        return false;
      }
    },
  };
}
