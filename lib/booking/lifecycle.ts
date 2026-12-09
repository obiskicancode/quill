/** Per-record expiry and payment verification for durable background tasks. */

import { and, eq, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  payments,
  reservationChanges,
  reservations,
  reservationStatusHistory,
} from '@/db/schema';
import { logger } from '@/lib/logger';
import { isPaymentProviderId, tryGetPaymentProvider } from '@/lib/payments';
import type { TaskResult } from '@/lib/workers/tasks';

import { completeOnlinePayment, failOnlinePayment } from './store';

/**
 * Expires unpaid online holds whose deadline has passed, leaving paid holds and
 * confirmed pay-at-hotel reservations untouched. Returns the number of reservations
 * expired.
 */
export async function expireStaleHolds(
  id?: string,
  executor?: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<number> {
  const expire = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  ) => {
    const result = await tx.execute(sql`
      WITH candidates AS (
        SELECT r.id FROM reservations r WHERE r.status='pending' AND r.hold_expires_at < now()
          AND (${id ?? null}::uuid IS NULL OR r.id=${id ?? null}::uuid)
        ORDER BY r.hold_expires_at,r.id LIMIT 100 FOR UPDATE ${id ? sql`` : sql`SKIP LOCKED`}
      )
      UPDATE reservations r
      SET status = 'expired', updated_at = now()
      WHERE r.id IN (SELECT id FROM candidates) AND r.status = 'pending'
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
  };
  return executor ? expire(executor) : db.transaction(expire);
}

/** Expires unpaid date-change requests whose hold has lapsed. */
export async function expireStaleChanges(
  id?: string,
  executor?: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<number> {
  const expire = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  ) => {
    const result = await tx.execute(sql`
      WITH candidates AS (
        SELECT id FROM reservation_changes
        WHERE status IN ('awaiting_payment','awaiting_transfer','payment_failed','awaiting_verification')
          AND hold_expires_at < now() AND (${id ?? null}::uuid IS NULL OR id=${id ?? null}::uuid)
        ORDER BY hold_expires_at,id LIMIT 100 FOR UPDATE ${id ? sql`` : sql`SKIP LOCKED`}
      )
      UPDATE reservation_changes SET status='expired',updated_at=now()
      WHERE id IN (SELECT id FROM candidates) RETURNING id
    `);
    return result.rows.length;
  };
  return executor ? expire(executor) : db.transaction(expire);
}

/** The deadline is always re-read: old delayed jobs cannot expire an extended hold. */
export async function prepareExpiry(
  kind: 'hold-expiry' | 'change-expiry',
  id: string,
): Promise<TaskResult> {
  const table = kind === 'hold-expiry' ? reservations : reservationChanges;
  const [record] = await db
    .select({ deadline: table.holdExpiresAt })
    .from(table)
    .where(eq(table.id, id));
  if (!record?.deadline) return { state: 'succeeded' };
  if (record.deadline.getTime() >= Date.now())
    return {
      state: 'pending',
      delayMs: record.deadline.getTime() - Date.now() + 1,
    };
  return {
    state: 'succeeded',
    apply: async (tx) => {
      if (kind === 'hold-expiry') await expireStaleHolds(id, tx);
      else await expireStaleChanges(id, tx);
    },
  };
}

/** Single-payment verification; transient failures are distinct from pending. */
export async function preparePaymentVerification(
  id: string,
): Promise<TaskResult> {
  const [payment] = await db.select().from(payments).where(eq(payments.id, id));
  if (!payment || payment.type === 'refund' || payment.status !== 'pending')
    return { state: 'succeeded' };
  if (!isPaymentProviderId(payment.provider))
    return {
      state: 'blocked',
      error: ERROR_MESSAGES.PAYMENT_PROVIDER_IS_NOT_ONLINE,
    };
  const providerId = payment.provider;
  const provider = tryGetPaymentProvider(providerId);
  if (!provider?.isConfigured() || !provider.verifyTransaction)
    return {
      state: 'blocked',
      error: ERROR_MESSAGES.PAYMENT_VERIFICATION_PROVIDER_IS_NOT_CONFIGURED,
    };
  const result = await provider.verifyTransaction(payment.reference);
  if (!result) throw new Error(ERROR_MESSAGES.PAYMENT_VERIFICATION_UNAVAILABLE);
  const observed = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  ) => {
    await tx
      .update(payments)
      .set({ updatedAt: new Date() })
      .where(and(eq(payments.id, id), eq(payments.status, 'pending')));
  };
  if (result.status === 'pending')
    return {
      state:
        payment.createdAt.getTime() < Date.now() - 7 * 86_400_000
          ? 'blocked'
          : 'pending',
      delayMs:
        payment.createdAt.getTime() < Date.now() - 86_400_000
          ? 3_600_000
          : 5 * 60_000,
      error:
        payment.createdAt.getTime() < Date.now() - 7 * 86_400_000
          ? ERROR_MESSAGES.PAYMENT_UNRESOLVED_FOR_SEVEN_DAYS_RECONCILE_WITH_PROVIDER
          : undefined,
      apply: observed,
    };
  return {
    state: 'succeeded',
    apply: async (tx) => {
      if (result.status === 'paid') {
        const outcome = await completeOnlinePayment(
          {
            provider: providerId,
            reference: payment.reference,
            amountMinor: result.amountMinor,
            currency: result.currency,
            payload: result.payload ?? {},
          },
          tx,
        );
        if (!outcome.ok)
          throw new Error(ERROR_MESSAGES.VERIFIED_PAYMENT_COULD_NOT_BE_APPLIED);
      } else
        await failOnlinePayment(
          {
            provider: providerId,
            reference: payment.reference,
            payload: result.payload ?? {},
          },
          tx,
        );
    },
  };
}
