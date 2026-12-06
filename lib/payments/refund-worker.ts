import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import { payments } from '@/db/schema';
import { logger } from '@/lib/logger';

import { createPaymentProvider as getPaymentProvider } from './factory';
import { isPaymentProviderId } from './provider';
import { settleProviderRefund } from './refunds';

/**
 * Background worker for provider refunds. Claims a small batch with a lease,
 * calls the provider, and records success or a retryable failure.
 */

const CLAIM_TTL_MS = 5 * 60 * 1000;

async function releaseClaim(id: string, error: string): Promise<void> {
  await db
    .update(payments)
    .set({
      refundClaimedAt: new Date(),
      refundLastError: error.slice(0, 500),
      updatedAt: new Date(),
    })
    .where(and(eq(payments.id, id), eq(payments.status, 'pending')));
}

/**
 * Processes pending provider refunds in a claimed batch and returns how many
 * were handled. Stale claims are retried; failures keep the refund pending.
 */
export async function processPendingProviderRefunds(
  signal?: AbortSignal,
  onProgress?: () => Promise<void>,
): Promise<number> {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - CLAIM_TTL_MS);

  const claimed = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.type, 'refund'),
          eq(payments.status, 'pending'),
          inArray(payments.provider, ['paystack', 'flutterwave', 'stripe']),
          isNotNull(payments.refundOfPaymentId),
          or(
            isNull(payments.refundClaimedAt),
            lt(payments.refundClaimedAt, staleBefore),
          ),
        ),
      )
      .orderBy(payments.createdAt)
      .limit(25)
      .for('update', { skipLocked: true });

    if (rows.length === 0) return [];

    await tx
      .update(payments)
      .set({
        refundClaimedAt: now,
        refundAttempts: sql`${payments.refundAttempts} + 1`,
        refundLastError: null,
        updatedAt: now,
      })
      .where(
        inArray(
          payments.id,
          rows.map((row) => row.id),
        ),
      );

    return rows;
  });

  let processed = 0;
  for (const refund of claimed) {
    if (signal?.aborted) break;
    try {
      if (!isPaymentProviderId(refund.provider)) {
        await releaseClaim(refund.id, 'Refund provider is not online');
        continue;
      }
      const [original] = await db
        .select()
        .from(payments)
        .where(eq(payments.id, refund.refundOfPaymentId!))
        .limit(1);
      if (!original) {
        await releaseClaim(refund.id, 'Original payment missing');
        logger.error('refund.original_payment_missing', {
          refund: refund.reference,
        });
        continue;
      }

      const provider = getPaymentProvider(refund.provider);
      if (!provider.isConfigured()) {
        await releaseClaim(refund.id, 'Refund provider is not configured');
        logger.warn('refund.provider_not_configured', {
          refund: refund.reference,
          provider: refund.provider,
        });
        continue;
      }

      try {
        const result = await provider.refund({
          reference: original.providerRef ?? original.reference,
          refundReference: refund.reference,
          amountMinor: refund.amountMinor,
          currency: refund.currency,
        });
        if (await settleProviderRefund(refund.provider, result)) processed += 1;
      } catch (error) {
        // Retain a retry delay; retry always uses the same provider refund identity.
        await releaseClaim(
          refund.id,
          error instanceof Error ? error.message : 'Refund outcome unknown',
        );
        logger.error('refund.reconciliation_required', {
          reference: refund.reference,
          error,
        });
      }
    } finally {
      await onProgress?.();
    }
  }

  if (processed > 0) logger.info('refund.processed', { count: processed });
  return processed;
}
