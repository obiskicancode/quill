/**
 * Scheduled booking lifecycle jobs. They expire unpaid holds and stale date
 * changes, repair paid reservations that were left in a non-final status, then
 * drain refunds and queued notifications.
 */
import { and, eq, inArray, lt, ne, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  payments,
  reservationChanges,
  reservationStatusHistory,
} from '@/db/schema';
import { logger } from '@/lib/logger';
import { processQueuedNotifications } from '@/lib/notifications/worker';
import { isPaymentProviderId, tryGetPaymentProvider } from '@/lib/payments';
import { processPendingProviderRefunds } from '@/lib/payments/refund-worker';
import { runJobs } from '@/lib/workers/jobs';

import { completeOnlinePayment, failOnlinePayment } from './store';

/**
 * Expires unpaid online holds whose deadline has passed, leaving paid holds and
 * confirmed pay-at-hotel reservations untouched. Returns the number of reservations
 * expired.
 */
export async function expireStaleHolds(): Promise<number> {
  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      UPDATE reservations r
      SET status = 'expired', updated_at = now()
      WHERE r.status = 'pending'
        AND r.hold_expires_at IS NOT NULL
        AND r.hold_expires_at < now()
        AND NOT EXISTS (
          SELECT 1 FROM payments p
          WHERE p.reservation_id = r.id AND p.status = 'paid' AND p.type <> 'refund'
        )
      RETURNING r.id, r.reference
    `);
    const rows = result.rows as { id: string; reference: string }[];
    if (rows.length > 0)
      await tx.insert(reservationStatusHistory).values(
        rows.map((row) => ({
          reservationId: row.id,
          fromStatus: 'pending' as const,
          toStatus: 'expired' as const,
          reason: 'hold_expired',
        })),
      );
    if (rows.length > 0)
      logger.info('lifecycle.holds_expired', { count: rows.length });
    return rows.length;
  });
}

/** Expires unpaid date-change requests whose hold has lapsed. */
export async function expireStaleChanges(): Promise<number> {
  const rows = await db
    .update(reservationChanges)
    .set({ status: 'expired', updatedAt: new Date() })
    .where(
      and(
        inArray(reservationChanges.status, [
          'awaiting_payment',
          'awaiting_transfer',
          'payment_failed',
          'awaiting_verification',
        ]),
        lt(reservationChanges.holdExpiresAt, new Date()),
      ),
    )
    .returning({ id: reservationChanges.id });
  if (rows.length > 0)
    logger.info('lifecycle.changes_expired', { count: rows.length });
  return rows.length;
}

/** Verify abandoned pending online attempts using provider truth, never a redirect. */
export async function reconcilePaidPayments(
  signal?: AbortSignal,
  onProgress?: () => Promise<void>,
): Promise<number> {
  const rows = await db
    .select({ reference: payments.reference, provider: payments.provider })
    .from(payments)
    .where(and(eq(payments.status, 'pending'), ne(payments.type, 'refund')))
    .orderBy(payments.createdAt)
    .limit(5);
  let applied = 0;
  for (const row of rows) {
    if (signal?.aborted) break;
    await onProgress?.();
    if (!isPaymentProviderId(row.provider)) continue;
    const provider = tryGetPaymentProvider(row.provider);
    const result = await provider?.verifyTransaction?.(row.reference);
    if (!result) continue;
    if (result.status === 'paid') {
      const outcome = await completeOnlinePayment({
        provider: row.provider,
        reference: row.reference,
        amountMinor: result.amountMinor,
        currency: result.currency,
        payload: result.payload ?? {},
      });
      if (outcome.ok && !outcome.already) applied++;
    } else if (result.status === 'failed') {
      await failOnlinePayment({
        provider: row.provider,
        reference: row.reference,
        payload: result.payload ?? {},
      });
    }
  }
  if (applied) logger.info('lifecycle.payments_reconciled', { count: applied });
  return applied;
}

/**
 * Runs lifecycle jobs in order, isolating failures between independent tasks.
 * On shutdown, finish the active task and skip the remaining tasks.
 */
export async function runLifecycleJobs(
  signal?: AbortSignal,
  onProgress?: () => Promise<void>,
) {
  return runJobs(
    {
      expiredHolds: expireStaleHolds,
      expiredChanges: expireStaleChanges,
      reconciledPayments: () => reconcilePaidPayments(signal, onProgress),
      processedRefunds: () => processPendingProviderRefunds(signal, onProgress),
      sentNotifications: () => processQueuedNotifications(signal, onProgress),
    },
    signal,
  );
}
