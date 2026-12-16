import { eq } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { payments, reservations } from '@/db/schema';
import type { Executor } from '@/lib/db/transaction';

import { insertRefundPayment } from './payment-ledger';

/** Reserve entitlement across original charges while holding the parent lock. */
export async function requestReservationRefund(
  tx: Executor,
  reservationId: string,
  amountMinor: number,
  reason: string,
) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0)
    throw new Error(ERROR_MESSAGES.REFUND_AMOUNT_MUST_BE_A_POSITIVE_INTEGER);
  await tx
    .select({ id: reservations.id })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .for('update');
  const rows = await tx
    .select()
    .from(payments)
    .where(eq(payments.reservationId, reservationId))
    .orderBy(payments.id);
  const sources = rows.filter(
    (p) => p.type !== 'refund' && p.status === 'paid',
  );
  let remaining = amountMinor;
  const plan = sources.map((source) => {
    const reserved = rows
      .filter(
        (p) =>
          p.refundOfPaymentId === source.id &&
          p.type === 'refund' &&
          ['pending', 'paid'].includes(p.status),
      )
      .reduce((n, p) => n + p.amountMinor, 0);
    const amount = Math.min(
      remaining,
      Math.max(0, source.amountMinor - reserved),
    );
    remaining -= amount;
    return { source, amount };
  });
  if (remaining > 0)
    throw new Error(ERROR_MESSAGES.REFUND_EXCEEDS_REMAINING_REFUNDABLE_BALANCE);
  const records = [];
  for (const { source, amount } of plan) {
    if (amount <= 0) continue;
    const online = !['cash', 'bank_transfer', 'pos'].includes(source.provider);
    const method = online ? 'original_payment' : 'manual_bank';
    const result = await insertRefundPayment(tx, {
      reservationId,
      amountMinor: amount,
      provider: source.provider,
      originalPaymentId: source.id,
      status: 'pending',
      method,
      reason,
    });
    records.push({
      id: result.refundId,
      at: Date.now(),
      amountMinor: amount,
      method: method as 'original_payment' | 'manual_bank',
      status: online ? ('initiated' as const) : ('pending_manual' as const),
    });
  }
  return records;
}
