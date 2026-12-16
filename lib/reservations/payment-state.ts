/**
 * Pure payment-state helpers shared by the admin reservation views.
 */

import type {
  AdminReservationStatus,
  PaymentState,
} from '@/types/reservation.types';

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
  return Math.max(0, totalMinor - amountPaidMinor + amountRefundedMinor);
}
