import { eq } from 'drizzle-orm';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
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
      ERROR_MESSAGES.THE_BOOKING_CHANGED_OR_IS_NO_LONGER_AVAILABLE_REFRESH_AND_TRY_AGAIN,
      { code: ERROR_CODES.VERSION_CONFLICT },
      { noCache: true },
    );
  }
}
