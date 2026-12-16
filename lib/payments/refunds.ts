import { and, eq, or } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  payments,
  refunds,
  reservations,
  reservationStatusHistory,
} from '@/db/schema';
import { sendRefundIssuedEmail } from '@/lib/mail';
import { recomputeReservationFinancials } from '@/lib/reservations/payment-ledger';
import type { PaymentProvider } from '@/types/checkout.types';

import type { QueryExecutor } from '../booking/store';
import type { ProviderRefund } from './provider';

/** Authenticated events and durable refund tasks share one monotonic settlement command. */
export async function settleProviderRefund(
  provider: PaymentProvider,
  result: ProviderRefund,
  executor?: QueryExecutor,
): Promise<boolean> {
  if (
    ![
      'pending',
      'processing',
      'processed',
      'failed',
      'needs_attention',
    ].includes(result.status)
  )
    throw new Error(ERROR_MESSAGES.INVALID_REFUND_STATUS);
  const [candidate] = await (executor ?? db)
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.type, 'refund'),
        eq(payments.provider, provider),
        or(
          eq(payments.reference, result.reference),
          eq(payments.providerRef, result.id),
        ),
      ),
    )
    .limit(1);
  if (!candidate) return false;
  const settle = async (tx: QueryExecutor) => {
    const [reservation] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, candidate.reservationId))
      .for('update');
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, candidate.id))
      .for('update');
    if (
      !reservation ||
      !payment ||
      payment.reference !== result.reference ||
      (payment.providerRef !== null && payment.providerRef !== result.id) ||
      payment.amountMinor !== result.amountMinor ||
      payment.currency !== result.currency
    )
      throw new Error(ERROR_MESSAGES.REFUND_VERIFICATION_MISMATCH);
    if (payment.status === 'paid') return true;
    // A confirmed failure is terminal; late pending events cannot reactivate it.
    if (payment.status === 'failed' && result.status !== 'processed')
      return true;
    // Provider failure does not erase the hotel's refund obligation. Keep its
    // capacity reserved for reconciliation, including delayed/out-of-order events.
    const status = result.status === 'processed' ? 'paid' : 'pending';
    await tx
      .update(payments)
      .set({
        status,
        providerRef: result.id,
        providerResponse: {
          refundStatus: result.status,
          refundReference: result.reference,
        },
        refundClaimedAt: new Date(),
        refundLastError:
          result.status === 'failed' || result.status === 'needs_attention'
            ? result.status
            : null,
        paidAt: status === 'paid' ? new Date() : null,
        reconciled: status === 'paid',
        reconciledAt: status === 'paid' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));
    await tx
      .update(refunds)
      .set({
        status: result.status,
        providerRef: result.id,
        processedAt: status === 'paid' ? new Date() : null,
      })
      .where(eq(refunds.paymentId, payment.id));
    await recomputeReservationFinancials(tx, reservation.id);
    if (status === 'paid' && reservation.guestEmail)
      await sendRefundIssuedEmail(
        {
          reservationId: reservation.id,
          paymentId: payment.id,
          reservationReference: reservation.reference,
          guestEmail: reservation.guestEmail,
          guestName: reservation.guestName,
          amountMinor: payment.amountMinor,
          method: 'Original payment',
          reference: payment.reference,
        },
        tx,
      );
    if (status !== 'pending')
      await tx.insert(reservationStatusHistory).values({
        reservationId: reservation.id,
        fromStatus: reservation.status,
        toStatus: reservation.status,
        reason: `Refund ${result.reference}: ${result.status}`,
      });
    return true;
  };
  return executor ? settle(executor) : db.transaction(settle);
}
