/**
 * Payment reconciliation calculations: summary metrics, period deltas and
 * manual-refund validation. All amounts are integer minor units.
 */

import { ERROR_MESSAGES } from '@/constants/error-messages';
import type {
  PaymentSummaryDelta,
  PaymentSummaryResponse,
} from '@/types/payments.types';

export interface RawPaymentRecord {
  id: string;
  count?: number;
  type: 'deposit' | 'balance' | 'full' | 'refund';
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  method: 'card' | 'ussd' | 'bank_transfer' | 'cash';
  provider:
    'paystack' | 'flutterwave' | 'stripe' | 'bank_transfer' | 'cash' | 'pos';
  amountMinor: number;
  recordedBy?: string | null;
  reconciled: boolean;
  reconciliationNote?: string | null;
  reconciledAt?: Date | string | null;
  reconciledBy?: string | null;
  note?: string | null;
  paidAt?: Date | string | null;
  createdAt: Date | string;
}

/**
 * Calculates payment summary metrics and delta against a prior period.
 * Reuse the revenue definitions from the dashboard:
 * Gross collected and signed net cash flow are separate measures.
 */
export function computePaymentSummary(params: {
  currentPayments: RawPaymentRecord[];
  previousPayments?: RawPaymentRecord[];
  range: { from: string; to: string; label: string };
}): PaymentSummaryResponse {
  const { currentPayments, previousPayments = [], range } = params;

  const calculatePeriodTotals = (list: RawPaymentRecord[]) => {
    let grossCollected = 0;
    let refunds = 0;
    let pendingTransfersCount = 0;
    let pendingTransfersMinor = 0;
    let failedCount = 0;
    let awaitingReconciledCount = 0;
    let awaitingReconciledMinor = 0;

    for (const p of list) {
      if (p.status === 'paid') {
        if (p.type === 'refund') {
          refunds += p.amountMinor;
        } else {
          grossCollected += p.amountMinor;
        }

        if (!p.reconciled) {
          awaitingReconciledCount += p.count ?? 1;
          awaitingReconciledMinor += p.amountMinor;
        }
      } else if (
        p.status === 'pending' &&
        p.type !== 'refund' &&
        p.method === 'bank_transfer'
      ) {
        pendingTransfersCount += p.count ?? 1;
        pendingTransfersMinor += p.amountMinor;
      } else if (p.status === 'failed') {
        failedCount += p.count ?? 1;
      }
    }

    return {
      collectedMinor: grossCollected,
      netRevenueMinor: grossCollected - refunds,
      refundsMinor: refunds,
      pendingTransfersCount,
      pendingTransfersMinor,
      failedCount,
      awaitingReconciledCount,
      awaitingReconciledMinor,
    };
  };

  const curr = calculatePeriodTotals(currentPayments);
  const prev = calculatePeriodTotals(previousPayments);

  const calcPercent = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100);
  };

  const delta: PaymentSummaryDelta = {
    collectedPercent: calcPercent(curr.collectedMinor, prev.collectedMinor),
    refundsPercent: calcPercent(curr.refundsMinor, prev.refundsMinor),
    collectedChangeMinor: curr.collectedMinor - prev.collectedMinor,
    refundsChangeMinor: curr.refundsMinor - prev.refundsMinor,
  };

  return {
    range,
    collectedMinor: curr.collectedMinor,
    refundsMinor: curr.refundsMinor,
    netRevenueMinor: curr.netRevenueMinor,
    pendingTransfersCount: curr.pendingTransfersCount,
    pendingTransfersMinor: curr.pendingTransfersMinor,
    failedCount: curr.failedCount,
    awaitingReconciledCount: curr.awaitingReconciledCount,
    awaitingReconciledMinor: curr.awaitingReconciledMinor,
    delta,
  };
}

/**
 * Validates a manual refund payout input.
 * It cannot exceed the refund due or the net amount paid on the reservation.
 */
export function validateManualRefundPayout(params: {
  refundDueMinor: number;
  payoutAmountMinor: number;
  reservationTotalPaidMinor: number;
  reservationTotalRefundedMinor: number;
}): { ok: boolean; error?: string } {
  const {
    refundDueMinor,
    payoutAmountMinor,
    reservationTotalPaidMinor,
    reservationTotalRefundedMinor,
  } = params;

  if (payoutAmountMinor <= 0) {
    return { ok: false, error: ERROR_MESSAGES.PAYOUT_AMOUNT_POSITIVE };
  }

  if (payoutAmountMinor > refundDueMinor) {
    return {
      ok: false,
      error: ERROR_MESSAGES.PAYOUT_EXCEEDS_REFUND_DUE(
        payoutAmountMinor,
        refundDueMinor,
      ),
    };
  }

  const remainingPaid =
    reservationTotalPaidMinor - reservationTotalRefundedMinor;
  if (payoutAmountMinor > remainingPaid) {
    return {
      ok: false,
      error: ERROR_MESSAGES.PAYOUT_EXCEEDS_REMAINING(remainingPaid),
    };
  }

  return { ok: true };
}

export function checkPayoutIdempotency(params: {
  idempotencyKey: string;
  recordedIdempotencyKeys: Map<
    string,
    { paymentId: string; amountMinor: number }
  >;
  paymentId: string;
}): {
  isDuplicate: boolean;
  previousRecord?: { paymentId: string; amountMinor: number };
} {
  const existing = params.recordedIdempotencyKeys.get(params.idempotencyKey);
  if (existing) {
    return { isDuplicate: true, previousRecord: existing };
  }
  return { isDuplicate: false };
}

type ReviewEntry = {
  status: string;
  reconciled: boolean;
  provider: string;
  method?: string | null;
  recordedBy?: string | null;
};

export function needsAnotherReviewer(p: ReviewEntry, actorId: string) {
  return (
    p.recordedBy === actorId &&
    (p.provider === 'pos' || p.provider === 'cash' || p.method === 'cash')
  );
}

export function canReconcile(p: ReviewEntry, actorId: string) {
  return (
    p.status === 'paid' && !p.reconciled && !needsAnotherReviewer(p, actorId)
  );
}

export function reconcilePayment(params: {
  payment: RawPaymentRecord;
  staffUserId: string;
  note?: string;
}): RawPaymentRecord {
  if (!canReconcile(params.payment, params.staffUserId)) return params.payment;
  return {
    ...params.payment,
    reconciled: true,
    reconciledAt: new Date(),
    reconciledBy: params.staffUserId,
    reconciliationNote: params.note?.trim() || null,
  };
}

/**
 * Unreconciles a payment. Only allowed for owners and requires a reason.
 */
export function unreconcilePayment(params: {
  payment: RawPaymentRecord;
  actorRole: string;
  reason: string;
}): { ok: boolean; updatedPayment?: RawPaymentRecord; error?: string } {
  if (params.actorRole !== 'owner') {
    return {
      ok: false,
      error: ERROR_MESSAGES.OWNERS_ONLY_UNRECONCILE,
    };
  }

  if (params.payment.status !== 'paid' || !params.payment.reconciled)
    return {
      ok: false,
      error: 'Only a reconciled, completed payment can be reversed.',
    };
  const trimmedReason = params.reason?.trim();
  if (!trimmedReason || trimmedReason.length < 5) {
    return {
      ok: false,
      error: ERROR_MESSAGES.UNRECONCILE_REASON_REQUIRED,
    };
  }

  const updatedPayment: RawPaymentRecord = {
    ...params.payment,
    reconciled: false,
    reconciledAt: null,
    reconciledBy: null,
    reconciliationNote: null,
  };

  return { ok: true, updatedPayment };
}
