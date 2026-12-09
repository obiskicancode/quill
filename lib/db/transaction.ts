import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { reservations } from '@/db/schema';

import {
  claimIdempotency,
  finishIdempotency,
} from './repositories/idempotency.repo';

export type Executor = Pick<
  typeof db,
  'select' | 'insert' | 'update' | 'delete' | 'execute'
>;

/** Join a caller-owned transaction, or own the full command transaction. */
export function inTransaction<T>(
  executor: Executor | undefined,
  work: (tx: Executor) => Promise<T>,
): Promise<T> {
  return executor ? work(executor) : db.transaction(work);
}

export function reservationTransaction<T>(
  id: string | null,
  executor: Executor | undefined,
  work: (tx: Executor) => Promise<T>,
): Promise<T> {
  return inTransaction(executor, async (tx) => {
    if (id)
      await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.id, id))
        .for('update');
    return work(tx);
  });
}

/** Claim, business writes and replay result commit together. Keys are resource scoped. */
export function reservationCommand<T>(
  key: string,
  input: unknown,
  reservationId: string | null,
  work: (tx: Executor) => Promise<T>,
): Promise<T> {
  const scopedKey = `${key}:${reservationId ?? 'create'}`;
  const requestHash = createHash('sha256')
    .update(JSON.stringify(input))
    .digest('hex');
  return db.transaction(async (tx) => {
    const claim = await claimIdempotency(
      scopedKey,
      3600,
      { requestHash, reservationId },
      tx,
    );
    if (!claim.claimed) {
      if (claim.record?.requestHash !== requestHash)
        throw new Error(
          ERROR_MESSAGES.VERSION_CONFLICT_IDEMPOTENCY_KEY_WAS_USED_FOR_ANOTHER_REQUEST,
        );
      if (claim.record?.response) return claim.record.response as T;
      throw new Error(ERROR_MESSAGES.VERSION_CONFLICT_REQUEST_IS_IN_PROGRESS);
    }
    const result = await reservationTransaction(reservationId, tx, work);
    await finishIdempotency(
      scopedKey,
      result,
      200,
      60,
      { requestHash, reservationId },
      tx,
    );
    return result;
  });
}
