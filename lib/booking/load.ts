import { eq } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  extras,
  paymentProofs,
  payments,
  refunds,
  reservationChanges,
  reservationExtras,
  reservations,
  reservationStatusHistory,
  roomTypes,
} from '@/db/schema';
import type { Executor as QueryExecutor } from '@/lib/db/transaction';
import type { ReservationSnapshot } from '@/types/booking.types';
import type { CheckoutBreakdown, PaymentMethod } from '@/types/checkout.types';
import type {
  PendingChange,
  RefundRecord,
  StoredCancellation,
} from '@/types/manage.types';

import {
  apiStatus,
  confirmationOf,
  historyType,
  logEvent,
  paymentModeOf,
  type StoredReservation,
} from './model';

/**
 * Loads a reservation and its related rows by reference. Pass an executor when
 * the caller already owns a transaction.
 */
export async function loadStoredReservation(
  reference: string,
  executor: QueryExecutor = db,
): Promise<StoredReservation | null> {
  const [row] = await executor
    .select()
    .from(reservations)
    .where(eq(reservations.reference, reference))
    .limit(1);
  if (!row) return null;
  // Drizzle queries are lazy. A transaction owns one pg client, so only
  // the pool can run independent reads in parallel.
  const reads = [
    executor
      .select()
      .from(roomTypes)
      .where(eq(roomTypes.id, row.roomTypeId))
      .limit(1),
    executor
      .select({
        name: reservationExtras.name,
        quantity: reservationExtras.quantity,
        slug: extras.slug,
      })
      .from(reservationExtras)
      .leftJoin(extras, eq(extras.id, reservationExtras.extraId))
      .where(eq(reservationExtras.reservationId, row.id)),
    executor
      .select()
      .from(payments)
      .where(eq(payments.reservationId, row.id))
      .orderBy(payments.createdAt),
    executor
      .select()
      .from(reservationStatusHistory)
      .where(eq(reservationStatusHistory.reservationId, row.id))
      .orderBy(reservationStatusHistory.createdAt),
    executor.select().from(refunds).where(eq(refunds.reservationId, row.id)),
    executor
      .select()
      .from(reservationChanges)
      .where(eq(reservationChanges.reservationId, row.id))
      .orderBy(reservationChanges.createdAt),
  ] as const;
  const [
    roomType,
    extraRows,
    paymentRows,
    historyRows,
    refundRows,
    changeRows,
  ] =
    executor === db
      ? await Promise.all(reads)
      : [
          await reads[0],
          await reads[1],
          await reads[2],
          await reads[3],
          await reads[4],
          await reads[5],
        ];
  const room = roomType[0];
  if (!room) return null;
  const latestPayment =
    [...paymentRows].reverse().find((payment) => payment.type !== 'refund') ??
    null;
  const proofRows = latestPayment
    ? await executor
        .select()
        .from(paymentProofs)
        .where(eq(paymentProofs.paymentId, latestPayment.id))
        .limit(1)
    : [];
  const proof = proofRows[0] ?? null;
  if (extraRows.some((extra) => !extra.slug))
    throw new Error(
      ERROR_MESSAGES.RESERVATION_EXTRA_MUST_REFERENCE_A_CATALOG_EXTRA,
    );
  const snapshot = (row.snapshot ?? null) as
    | (ReservationSnapshot & {
        cancellation?: StoredCancellation;
      })
    | null;
  if (!snapshot) return null;
  const dueNowMinor = row.depositRequiredMinor;
  const change = [...changeRows]
    .reverse()
    .find((c) =>
      [
        'awaiting_payment',
        'awaiting_transfer',
        'awaiting_verification',
        'payment_failed',
      ].includes(c.status),
    );
  const pendingChange: PendingChange | null = change
    ? {
        changeId: change.id,
        roomId: change.newRoomId ?? undefined,
        checkIn: change.checkIn,
        checkOut: change.checkOut,
        breakdown: change.breakdown as unknown as CheckoutBreakdown,
        totalMinor: change.totalMinor,
        amountDueMinor: change.amountDueMinor,
        holdExpiresAt: change.holdExpiresAt.getTime(),
        method: change.method as PaymentMethod | null,
        status: change.status as PendingChange['status'],
        roomReassigned: change.roomReassigned,
        policy: change.policy as unknown as PendingChange['policy'],
      }
    : null;
  const linkedPayments = new Map(
    paymentRows.map((payment) => [payment.id, payment]),
  );
  const refundRecords: RefundRecord[] = refundRows.map((record) => {
    const payment = record.paymentId
      ? linkedPayments.get(record.paymentId)
      : null;
    const isOnline = record.method === 'original_payment';
    return {
      id: record.id,
      at: record.createdAt.getTime(),
      amountMinor: record.amountMinor,
      reason: record.reason,
      method: isOnline ? 'original_payment' : 'manual_bank',
      status:
        payment?.status === 'paid' || record.status === 'processed'
          ? 'processed'
          : payment?.status === 'failed' || record.status === 'failed'
            ? 'failed'
            : isOnline
              ? 'initiated'
              : 'pending_manual',
    };
  });
  const stored: StoredReservation = {
    version: row.updatedAt?.toISOString(),
    id: row.id,
    roomId: row.roomId,
    roomTypeId: row.roomTypeId,
    reference: row.reference,
    roomSlug: room.slug,
    stay: {
      checkIn: row.checkIn,
      checkOut: row.checkOut,
      adults: row.adults,
      children: row.children,
      extraBed: Boolean((snapshot.breakdown as CheckoutBreakdown).extraBed),
    },
    extras: extraRows.map((e) => ({
      id: e.slug!,
      quantity: e.quantity,
    })),
    totals: {
      totalMinor: row.totalMinor,
      dueNowMinor,
      balanceAtHotelMinor: Math.max(0, row.totalMinor - dueNowMinor),
    },
    mode: paymentModeOf(row.paymentMode),
    confirmationMode: confirmationOf(row.confirmationMode),
    deskTender:
      latestPayment?.provider === 'cash' || latestPayment?.provider === 'pos'
        ? latestPayment.provider
        : undefined,
    method:
      latestPayment?.provider === 'cash' || latestPayment?.provider === 'pos'
        ? null
        : latestPayment?.provider === 'bank_transfer'
          ? 'bank_transfer'
          : latestPayment
            ? 'online'
            : null,
    status: apiStatus(row, latestPayment, Boolean(proof)),
    holdExpiresAt: (row.holdExpiresAt ?? row.createdAt).getTime(),
    termsAcceptedAt: (row.termsAcceptedAt ?? row.createdAt).toISOString(),
    createdAt: row.createdAt.getTime(),
    proof: proof ? { type: proof.mimeType, size: proof.sizeBytes } : null,
    guest: {
      fullName: row.guestName,
      email: row.guestEmail ?? '',
      phone: row.guestPhone,
      country: row.guestCountry ?? '',
      arrivalTime: row.arrivalTime ?? '',
      specialRequests: row.specialRequests ?? '',
    },
    snapshot,
    paidMinor: row.amountPaidMinor,
    refundedMinor: row.amountRefundedMinor,
    pendingRefundMinor: paymentRows
      .filter((p) => p.type === 'refund' && p.status === 'pending')
      .reduce((n, p) => n + p.amountMinor, 0),
    paymentReference: latestPayment?.reference ?? null,
    paymentProvider: latestPayment?.provider ?? null,
    paidAt: latestPayment?.paidAt?.getTime() ?? null,
    history: historyRows.map((h) => ({
      id: h.id,
      at: h.createdAt.getTime(),
      type: historyType(h.toStatus),
      detail: h.reason ?? undefined,
    })),
    changeCount: row.changeCount,
    cancellation: snapshot.cancellation ?? null,
    cancelledAt: row.cancelledAt?.getTime() ?? null,
    refunds: refundRecords,
    pendingChange,
  };
  const now = Date.now();
  const pc = stored.pendingChange;
  if (pc && now > pc.holdExpiresAt) {
    stored.pendingChange = null;
    logEvent(
      stored,
      'change_expired',
      'Your current dates stayed as they were.',
    );
  }
  const expirable =
    [
      'pending_payment',
      'awaiting_transfer',
      'awaiting_verification',
      'payment_failed',
    ].includes(stored.status) ||
    (stored.status === 'pending_approval' && stored.paidMinor === 0);
  if (now > stored.holdExpiresAt && stored.paidMinor === 0 && expirable) {
    stored.status = 'expired';
    logEvent(stored, 'expired');
  }
  return stored;
}
