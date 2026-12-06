import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { reservations } from '@/db/schema';
import {
  loadStoredReservation,
  type StoredReservation,
} from '@/lib/booking/store';
import type { Executor } from '@/lib/db/transaction';
import { apiFail } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';

/** Hold the reservation lock from load through mutation, outbox and replay persistence. */
export async function guestReservationCommand(
  reference: string,
  work: (r: StoredReservation | null, tx: Executor) => Promise<Response>,
): Promise<Response> {
  try {
    return await db.transaction(async (tx) => {
      await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.reference, reference))
        .for('update');
      const response = await work(
        await loadStoredReservation(reference, tx),
        tx,
      );
      if (!response.ok) throw response;
      return response;
    });
  } catch (error) {
    if (error instanceof Response) return error;
    logger.error('booking.command_failed', { reference, error });
    return apiFail(
      409,
      'The booking changed or is no longer available. Refresh and try again.',
      { code: 'VERSION_CONFLICT' },
      { noCache: true },
    );
  }
}
