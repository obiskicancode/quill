/**
 * Pure payment-state helpers shared by the admin reservation views.
 */

import type { Reservation } from '@/db/types';
import { balanceFromLedger } from '@/lib/reservations/ledger';
import type {
  AdminReservationStatus,
  PaymentState,
  ReservationPaymentItem,
} from '@/types/reservation.types';

export function isPendingBankTransfer(
  payment: Pick<ReservationPaymentItem, 'provider' | 'type' | 'status'>,
) {
  return (
    payment.provider === 'bank_transfer' &&
    payment.status === 'pending' &&
    payment.type !== 'refund'
  );
}

/** Classifies a reservation from its total, paid and refunded amounts. */
export function computePaymentState(
  totalMinor: number,
  amountPaidMinor: number,
  amountRefundedMinor: number,
): PaymentState {
  const net = Math.max(0, amountPaidMinor - amountRefundedMinor);
  if (net === 0 && amountRefundedMinor > 0) return 'refunded';
  if (net >= totalMinor && totalMinor > 0) return 'fully_paid';
  if (net > 0) return 'deposit_paid';
  return 'unpaid';
}

/** Remaining balance due; cancelled or expired reservations owe zero. */
export function computeBalanceDue(
  totalMinor: number,
  amountPaidMinor: number,
  amountRefundedMinor: number,
  status: AdminReservationStatus,
): number {
  if (status === 'cancelled' || status === 'expired') return 0;
  return balanceFromLedger(totalMinor, amountPaidMinor, amountRefundedMinor);
}

/** Only settled receipts remaining after refunds count toward confirmation. */
export function shouldConfirmAfterPayment(
  reservation: Pick<
    Reservation,
    'status' | 'confirmationMode' | 'depositRequiredMinor' | 'totalMinor'
  >,
  ledger: { paidMinor: number; refundedMinor: number } | null,
): boolean {
  return (
    reservation.status === 'pending' &&
    reservation.confirmationMode === 'instant' &&
    ledger !== null &&
    ledger.paidMinor - ledger.refundedMinor >=
      Math.min(reservation.depositRequiredMinor, reservation.totalMinor)
  );
}
