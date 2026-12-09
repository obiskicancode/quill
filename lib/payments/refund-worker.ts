import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { payments } from '@/db/schema';
import { retryDelay, type TaskResult } from '@/lib/workers/tasks';

import { tryGetPaymentProvider } from './factory';
import { isPaymentProviderId } from './provider';
import { settleProviderRefund } from './refunds';

const CLAIM_TTL_MS = 5 * 60 * 1000;

/** One durable obligation, one stable provider identity, no HTTP in a transaction. */
export async function prepareProviderRefund(id: string): Promise<TaskResult> {
  const [candidate] = await db
    .select()
    .from(payments)
    .where(eq(payments.id, id));
  if (!candidate || candidate.type !== 'refund' || candidate.status === 'paid')
    return { state: 'succeeded' };
  if (
    candidate.status !== 'pending' ||
    !candidate.refundOfPaymentId ||
    !isPaymentProviderId(candidate.provider)
  )
    return {
      state: 'blocked',
      error: ERROR_MESSAGES.INVALID_PROVIDER_REFUND_OBLIGATION,
    };
  const providerId = candidate.provider;
  const provider = tryGetPaymentProvider(providerId);
  if (!provider?.isConfigured())
    return {
      state: 'blocked',
      error: ERROR_MESSAGES.REFUND_PROVIDER_IS_NOT_CONFIGURED,
    };
  const due = candidate.refundClaimedAt
    ? candidate.refundClaimedAt.getTime() + CLAIM_TTL_MS
    : 0;
  if (due > Date.now()) return { state: 'pending', delayMs: due - Date.now() };
  const [original] = await db
    .select()
    .from(payments)
    .where(eq(payments.id, candidate.refundOfPaymentId));
  if (!original)
    return { state: 'blocked', error: ERROR_MESSAGES.ORIGINAL_PAYMENT_MISSING };
  const [claimed] = await db
    .update(payments)
    .set({
      refundClaimedAt: new Date(),
      refundAttempts: sql`${payments.refundAttempts}+1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(payments.id, id),
        eq(payments.type, 'refund'),
        eq(payments.status, 'pending'),
        eq(payments.refundAttempts, candidate.refundAttempts),
        or(
          isNull(payments.refundClaimedAt),
          lt(payments.refundClaimedAt, new Date(Date.now() - CLAIM_TTL_MS)),
        ),
      ),
    )
    .returning();
  if (!claimed) return { state: 'pending', delayMs: CLAIM_TTL_MS };
  const failure = (message: string, blocked: boolean): TaskResult => ({
    state: blocked ? 'blocked' : 'pending',
    error: message,
    delayMs: Math.max(
      CLAIM_TTL_MS,
      retryDelay(claimed.refundAttempts, CLAIM_TTL_MS),
    ),
    apply: async (tx) => {
      await tx
        .update(payments)
        .set({ refundLastError: message.slice(0, 500), updatedAt: new Date() })
        .where(
          and(
            eq(payments.id, id),
            eq(payments.status, 'pending'),
            eq(payments.refundAttempts, claimed.refundAttempts),
          ),
        );
    },
  });
  try {
    // Once an initiation may have escaped, reconciliation comes first. A missing
    // lookup must not cause a second POST on an unproven idempotency contract.
    const result =
      candidate.refundAttempts > 0
        ? await provider.verifyRefund?.(candidate.reference)
        : await provider.refund({
            reference: original.providerRef ?? original.reference,
            refundReference: candidate.reference,
            amountMinor: candidate.amountMinor,
            currency: candidate.currency,
          });
    if (!result)
      return failure(
        ERROR_MESSAGES.PREVIOUS_REFUND_OUTCOME_UNKNOWN_PROVIDER_RECONCILIATION_REQUIRED_BEFORE_RESUBMISSION,
        true,
      );
    if (
      result.reference !== candidate.reference ||
      result.currency !== candidate.currency ||
      result.amountMinor !== candidate.amountMinor
    )
      return failure(ERROR_MESSAGES.REFUND_VERIFICATION_MISMATCH, true);
    const state =
      result.status === 'processed'
        ? 'succeeded'
        : ['failed', 'needs_attention'].includes(result.status)
          ? 'blocked'
          : 'pending';
    return {
      state,
      delayMs: CLAIM_TTL_MS,
      error:
        state === 'blocked'
          ? ERROR_MESSAGES.PROVIDER_REFUND_STATUS(result.status)
          : undefined,
      apply: async (tx) => {
        await settleProviderRefund(providerId, result, tx);
      },
    };
  } catch (error) {
    return failure(
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.REFUND_OUTCOME_UNKNOWN,
      false,
    );
  }
}
