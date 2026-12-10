/**
 * Provider-agnostic payment contracts. Adapters translate these types to each
 * gateway; amounts are always integer minor units and signature verification is
 * owned by the adapter rather than this shared layer.
 */
import { ERROR_CODES } from '@/constants/error-codes';
import type { PaymentProvider } from '@/types/checkout.types';

export interface PaymentInitialization {
  email: string;
  currency: string;
  amountMinor: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

/** Where the guest should be redirected to complete payment. */
export interface InitializedPayment {
  redirectUrl: string;
}

/** Raw webhook request; the adapter verifies the signature against `rawBody`. */
export interface PaymentWebhookInput {
  rawBody: string;
  headers: Headers;
}

export type PaymentWebhookStatus = 'paid' | 'failed' | 'ignored' | 'refund';

/** Provider-independent webhook event used by the shared pipeline. */
export interface PaymentWebhookEvent {
  eventId: string;
  type: string;
  status: PaymentWebhookStatus;
  reference: string;
  amountMinor: number;
  currency: string;
  refund?: ProviderRefund;
  payload: Record<string, unknown>;
  headers: Record<string, string>;
}

export type WebhookVerification =
  | { ok: true; event: PaymentWebhookEvent }
  | {
      ok: false;
      reason:
        | typeof ERROR_CODES.WEBHOOK_INVALID_SIGNATURE
        | typeof ERROR_CODES.WEBHOOK_INVALID_PAYLOAD;
    };

/** Refund request sent to a provider for the original transaction reference. */
export interface PaymentRefundInput {
  reference: string;
  refundReference: string;
  currency: string;
  amountMinor: number;
}

export interface ProviderRefund {
  id: string;
  reference: string;
  amountMinor: number;
  currency: string;
  status: 'pending' | 'processing' | 'processed' | 'failed' | 'needs_attention';
}

export interface PaymentVerificationResult {
  status: 'paid' | 'failed' | 'pending';
  currency: string;
  amountMinor: number;
  payload?: Record<string, unknown>;
}

/** Every online payment provider implements this contract. Add a provider by registering a factory. */
export interface PaymentProviderAdapter {
  readonly id: PaymentProvider;
  readonly label: string;
  isConfigured(): boolean;
  initialize(input: PaymentInitialization): Promise<InitializedPayment>;
  verifyWebhook(input: PaymentWebhookInput): Promise<WebhookVerification>;
  refund(input: PaymentRefundInput): Promise<ProviderRefund>;
  verifyRefund?(reference: string): Promise<ProviderRefund | null>;
  verifyTransaction?(
    reference: string,
  ): Promise<PaymentVerificationResult | null>;
}

export type PaymentProviderFactory = () => PaymentProviderAdapter;

export const PAYMENT_PROVIDER_IDS: readonly PaymentProvider[] = [
  'paystack',
  'flutterwave',
  'stripe',
];

export function isPaymentProviderId(value: string): value is PaymentProvider {
  return (PAYMENT_PROVIDER_IDS as readonly string[]).includes(value);
}
