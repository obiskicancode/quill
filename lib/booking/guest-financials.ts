import type { GuestCancellation, PaymentLabel } from '@/types/booking.types';

import type { StoredReservation } from './model';

/** Cancellation obligations use this reason at both the staff and guest allocation entry points. */
export function cancellationRefundRecords(
  refunds: StoredReservation['refunds'],
) {
  return refunds.filter((entry) =>
    entry.reason?.startsWith('Cancellation refund: '),
  );
}

export function guestCancellation(
  r: StoredReservation,
): GuestCancellation | null {
  const snapshot = r.cancellation;
  const at = snapshot?.at ?? r.cancelledAt;
  if (r.status !== 'cancelled' || at == null) return null;

  const rows = cancellationRefundRecords(r.refunds);
  const base = {
    at: new Date(at).toISOString(),
    retainedMinor:
      snapshot?.refund.retainedMinor ?? r.snapshot?.staffRetentionMinor ?? 0,
    timeline: snapshot?.refund.timeline ?? null,
  };
  if (rows.length === 0) {
    return {
      ...base,
      refundMinor: snapshot?.refund.refundMinor ?? 0,
      refundProcessedMinor: 0,
      refundPendingMinor: snapshot?.refund.refundMinor ?? 0,
      refundStatus:
        snapshot?.refundStatus ?? (r.paidMinor > 0 ? 'unknown' : 'none'),
      refundMethod: snapshot?.refund.refundMethod ?? 'none',
    };
  }
  const processed = rows
    .filter((row) => row.status === 'processed')
    .reduce((sum, row) => sum + row.amountMinor, 0);
  const pending = rows.filter(
    (row) => row.status === 'initiated' || row.status === 'pending_manual',
  );
  const pendingMinor = pending.reduce((sum, row) => sum + row.amountMinor, 0);
  const hasFailed = rows.some((row) => row.status === 'failed');
  const manual =
    pending.length > 0 && pending.every((row) => row.method === 'manual_bank');
  const online =
    pending.length > 0 &&
    pending.every((row) => row.method === 'original_payment');
  return {
    ...base,
    refundMinor: rows.reduce((sum, row) => sum + row.amountMinor, 0),
    refundProcessedMinor: processed,
    refundPendingMinor: pendingMinor,
    refundStatus: hasFailed
      ? 'attention_required'
      : pendingMinor > 0
        ? processed > 0
          ? 'partially_processed'
          : manual
            ? 'pending_manual'
            : 'initiated'
        : processed > 0
          ? 'processed'
          : 'unknown',
    refundMethod: manual ? 'manual_bank' : online ? 'original_payment' : 'none',
  };
}

export function guestPaymentLabel(
  r: StoredReservation,
  cancellation: GuestCancellation | null,
): PaymentLabel {
  if (r.status === 'cancelled') {
    switch (cancellation?.refundStatus) {
      case 'initiated':
        return 'Refund started';
      case 'pending_manual':
        return 'Refund pending';
      case 'partially_processed':
        return 'Refund partly paid';
      case 'processed':
        return 'Refund paid';
      case 'attention_required':
        return 'Refund needs review';
      default:
        return 'Cancelled';
    }
  }
  const net = Math.max(0, r.paidMinor - r.refundedMinor);
  const settled: PaymentLabel | null =
    net <= 0
      ? null
      : net >= r.totals.totalMinor
        ? 'Paid'
        : r.mode === 'deposit'
          ? 'Deposit paid'
          : 'Partially paid';
  switch (r.status) {
    case 'confirmed':
    case 'checked_in':
    case 'checked_out':
    case 'no_show':
    case 'reserved_pay_at_hotel':
      return (
        settled ?? (r.mode === 'pay_at_hotel' ? 'Pay at hotel' : 'Not paid')
      );
    case 'pending_payment':
      return 'Awaiting confirmation';
    case 'awaiting_transfer':
    case 'awaiting_verification':
      return 'Awaiting verification';
    case 'pending_approval':
      return (
        settled ??
        (r.mode === 'pay_at_hotel' ? 'Pay at hotel' : 'Awaiting hotel approval')
      );
    default:
      return 'Not paid';
  }
}
