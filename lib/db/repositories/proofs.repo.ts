import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import { paymentProofs, payments } from '@/db/schema';

/** Selects only proofs belonging to this reservation and, when provided, payment. */
export async function findReservationProof(
  reservationId: string,
  paymentId?: string,
) {
  const [row] = await db
    .select({ proof: paymentProofs, paymentId: payments.id })
    .from(paymentProofs)
    .innerJoin(payments, eq(paymentProofs.paymentId, payments.id))
    .where(
      and(
        eq(payments.reservationId, reservationId),
        paymentId ? eq(payments.id, paymentId) : undefined,
      ),
    )
    .orderBy(desc(paymentProofs.uploadedAt))
    .limit(1);
  return row ?? null;
}
