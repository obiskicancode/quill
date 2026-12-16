/** Administrative commands. Every mutation joins or owns a locked reservation transaction. */
import { createHash } from 'node:crypto';
import { and, eq, inArray, or, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  auditLogs,
  enquiries,
  notificationLogs,
  payments,
  refunds,
  reservationChanges,
  reservationNights,
  reservations,
  reservationStatusHistory,
  rooms,
  roomTypes,
} from '@/db/schema';
import { can } from '@/lib/auth/permissions';
import { buildSnapshot } from '@/lib/booking/snapshot';
import {
  applyStayChange,
  loadStoredReservation,
  replaceReservationExtras,
  saveStoredReservation,
  type StoredReservation,
} from '@/lib/booking/store';
import { buildCheckoutQuote } from '@/lib/checkout/quote';
import { getCheckoutSettings } from '@/lib/checkout/settings';
import { nightsBetween, zonedClock } from '@/lib/dates';
import { createReference } from '@/lib/db/reference';
import { findAvailableRoom } from '@/lib/db/repositories/rooms.repo';
import { reservationTransaction, type Executor } from '@/lib/db/transaction';
import { formatMinor } from '@/lib/format';
import { freeDeadline, previewCancellation } from '@/lib/manage/rules';
import { getManageSettings } from '@/lib/manage/settings';
import { cancellationNoticeVariables } from '@/lib/notifications/cancellation';
import { isPaymentProviderId } from '@/lib/payments/provider';
import {
  balanceFromLedger,
  insertRefundPayment,
  recomputeReservationFinancials,
} from '@/lib/reservations/payment-ledger';
import {
  isPendingBankTransfer,
  shouldConfirmAfterPayment,
} from '@/lib/reservations/payment-state';
import { staffQuote } from '@/lib/reservations/pricing';
import { requestReservationRefund } from '@/lib/reservations/refund-allocation';
import { getRoomDetail } from '@/lib/rooms/detail';
import type { AdminRole } from '@/types/auth.types';
import type { ISODate } from '@/types/dates.types';
import type {
  CancelInput,
  changeDatesInput,
  CreateReservationInput,
  EditDetailsInput,
  NoShowInput,
  RecordPaymentInput,
  RefundInput,
} from '@/types/reservation.types';

function verifyVersion(updatedAt: Date, expectedVersion: string) {
  const currentIso = updatedAt.toISOString();
  if (currentIso !== expectedVersion) {
    throw new Error(ERROR_MESSAGES.RESERVATION_VERSION_CONFLICT);
  }
}
export async function listAvailableRoomsForStay(
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  excludeReservationId?: string,
) {
  const result = await db.execute(sql`
    SELECT r.id, r.room_number as "roomNumber", r.floor
    FROM rooms r
    WHERE r.room_type_id = ${roomTypeId}
      AND r.status = 'active'
      AND r.is_active = true
      AND NOT EXISTS (
        SELECT 1 FROM room_allocations a
        WHERE a.room_id = r.id
          ${excludeReservationId ? sql`AND a.booking_key != ${excludeReservationId}::uuid` : sql``}
          AND daterange(a.start_date, a.end_date, '[)') && daterange(${checkIn}::date, ${checkOut}::date, '[)')
      )
    ORDER BY r.room_number
  `);
  return (
    (result.rows as unknown as {
      id: string;
      roomNumber: string;
      floor: number | null;
    }[]) ?? []
  );
}
/** Updates guest details and records the change and notification. */
export async function updateReservationDetails(
  id: string,
  version: string,
  data: EditDetailsInput,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    if (res.status === 'cancelled' || res.status === 'expired') {
      throw new Error(ERROR_MESSAGES.CANNOT_EDIT_INACTIVE_BOOKING);
    }
    const emailChanged = data.email && data.email !== res.guestEmail;
    const [updated] = await tx
      .update(reservations)
      .set({
        guestName: data.fullName,
        guestEmail: data.email || null,
        guestEmailMissing: !data.email,
        guestPhone: data.phone,
        guestCountry: data.country || res.guestCountry,
        arrivalTime: data.arrivalTime ?? res.arrivalTime,
        specialRequests: data.specialRequests ?? res.specialRequests,
        notes: data.internalNotes ?? res.notes,
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, id))
      .returning();
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: id,
      action: 'edit_details',
      reason: 'Updated guest details and notes',
      changes: {
        before: {
          guestName: res.guestName,
          guestEmail: res.guestEmail,
          guestPhone: res.guestPhone,
          notes: res.notes,
        },
        after: {
          guestName: data.fullName,
          guestEmail: data.email,
          guestPhone: data.phone,
          notes: data.internalNotes,
        },
      },
    });
    if (emailChanged && data.email) {
      await tx.insert(notificationLogs).values({
        reservationId: id,
        templateKey: 'booking_confirmation',
        channel: 'email',
        recipient: data.email,
        subject: `Your Booking at Quill Apartments (${res.reference})`,
        status: 'queued',
        dedupeKey: `${res.reference}:email_update:${Date.now()}`,
      });
    }
    return updated;
  });
}
/** Moves a reservation to another room after checking availability. */
export async function reassignReservationRoom(
  id: string,
  version: string,
  newRoomId: string,
  note: string | undefined,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    if (!['pending', 'confirmed', 'checked_in'].includes(res.status)) {
      throw new Error(ERROR_MESSAGES.ROOM_REASSIGN_INACTIVE);
    }
    const [targetRoom] = await tx
      .select()
      .from(rooms)
      .where(
        and(
          eq(rooms.id, newRoomId),
          eq(rooms.isActive, true),
          eq(rooms.status, 'active'),
        ),
      )
      .limit(1);
    if (!targetRoom) throw new Error(ERROR_MESSAGES.ROOM_REASSIGN_NOT_FOUND);
    if (targetRoom.roomTypeId !== res.roomTypeId) {
      throw new Error(ERROR_MESSAGES.ROOM_REASSIGN_TYPE_MISMATCH);
    }
    const conflictRes = await tx.execute(sql`
      SELECT x.reference FROM reservations x
      WHERE x.room_id = ${newRoomId}
        AND x.id != ${id}
        AND x.status IN ('pending', 'confirmed', 'checked_in')
        AND daterange(x.check_in, x.check_out, '[)') && daterange(${res.checkIn}::date, ${res.checkOut}::date, '[)')
      LIMIT 1
    `);
    if (conflictRes.rows?.length) {
      throw new Error(ERROR_MESSAGES.ROOM_ALREADY_RESERVED);
    }
    const conflictBlock = await tx.execute(sql`
      SELECT b.id FROM room_blocks b
      WHERE b.room_id = ${newRoomId}
        AND daterange(b.start_date, b.end_date, '[)') && daterange(${res.checkIn}::date, ${res.checkOut}::date, '[)')
      LIMIT 1
    `);
    if (conflictBlock.rows?.length) {
      throw new Error(ERROR_MESSAGES.ROOM_BLOCKED_FOR_DATES);
    }
    const [updated] = await tx
      .update(reservations)
      .set({
        roomId: newRoomId,
        notes: note
          ? res.notes
            ? `${res.notes}\nRoom reassign note: ${note}`
            : `Room reassign note: ${note}`
          : res.notes,
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, id))
      .returning();
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: id,
      action: 'reassign_room',
      reason: note || 'Reassigned to another room of same type',
      changes: {
        fromRoomId: res.roomId,
        toRoomId: newRoomId,
      },
    });
    return updated;
  });
}
export async function recordAdminPayment(
  id: string,
  version: string,
  data: RecordPaymentInput,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    if (res.status === 'cancelled' || res.status === 'expired') {
      throw new Error(ERROR_MESSAGES.CANNOT_RECORD_PAYMENT_CANCELLED);
    }
    const balanceMinor = balanceFromLedger(
      res.totalMinor,
      res.amountPaidMinor,
      res.amountRefundedMinor,
    );
    if (balanceMinor <= 0 && res.status !== 'pending') {
      throw new Error(ERROR_MESSAGES.RESERVATION_FULLY_PAID);
    }
    if (data.amountMinor > balanceMinor) {
      throw new Error(
        ERROR_MESSAGES.PAYMENT_EXCEEDS_BALANCE(data.amountMinor, balanceMinor),
      );
    }
    const paymentId = crypto.randomUUID();
    const providerEnum =
      data.method === 'cash'
        ? 'cash'
        : data.method === 'bank_transfer'
          ? 'bank_transfer'
          : 'pos';
    await tx.insert(payments).values({
      id: paymentId,
      reservationId: id,
      reference: data.reference,
      provider: providerEnum,
      type: data.type,
      status: 'paid',
      amountMinor: data.amountMinor,
      currency: 'NGN',
      channel: data.method,
      reconciled: true,
      reconciledAt: new Date(),
      reconciledBy: staffId,
      note: data.note,
      paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
    });
    const ledger = await recomputeReservationFinancials(tx, id, res.totalMinor);
    const newPaidMinor = ledger?.paidMinor ?? res.amountPaidMinor;
    const shouldConfirm = shouldConfirmAfterPayment(res, ledger);
    const [updated] = await tx
      .update(reservations)
      .set({
        status: shouldConfirm ? 'confirmed' : res.status,
        confirmedAt: shouldConfirm ? new Date() : res.confirmedAt,
        confirmedBy: shouldConfirm ? staffId : res.confirmedBy,
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, id))
      .returning();
    if (shouldConfirm) {
      await tx.insert(reservationStatusHistory).values({
        reservationId: id,
        fromStatus: 'pending',
        toStatus: 'confirmed',
        reason: 'Payment received meeting booking requirement',
        changedBy: staffId,
      });
      if (res.guestEmail) {
        await tx.insert(notificationLogs).values({
          reservationId: id,
          templateKey: 'booking_confirmation',
          channel: 'email',
          recipient: res.guestEmail,
          subject: `Booking Confirmed: ${res.reference}`,
          status: 'queued',
          dedupeKey: `${res.reference}:payment_confirmed:${Date.now()}`,
        });
      }
    }
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation_payment',
      entityId: paymentId,
      action: 'record_payment',
      reason:
        data.note || `Recorded payment of ${formatMinor(data.amountMinor)}`,
      changes: {
        amountMinor: data.amountMinor,
        method: data.method,
        reference: data.reference,
        newPaidMinor,
      },
    });
    return updated;
  });
}
/**
 * Verifies an uploaded transfer proof, marks the payment paid and advances the
 * reservation in one transaction.
 */
export async function verifyBankTransfer(
  id: string,
  paymentId: string,
  action: 'verify' | 'reject',
  version: string,
  verifiedAmountMinor: number | undefined,
  reason: string | undefined,
  note: string | undefined,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [pay] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.reservationId, id)))
      .limit(1)
      .for('update');
    if (!pay) throw new Error(ERROR_MESSAGES.PAYMENT_RECORD_NOT_FOUND);
    if (!isPendingBankTransfer(pay)) {
      throw new Error(ERROR_MESSAGES.ONLY_PENDING_BANK_TRANSFERS);
    }
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1)
      .for('update');
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    const closed = ['expired', 'cancelled', 'no_show', 'checked_out'].includes(
      res.status,
    );
    if (action === 'verify') {
      const verifiedMinor = verifiedAmountMinor ?? pay.amountMinor;
      await tx
        .update(payments)
        .set({
          status: 'paid',
          amountMinor: verifiedMinor,
          paidAt: new Date(),
          reconciled: true,
          reconciledAt: new Date(),
          reconciledBy: staffId,
          note: note ?? pay.note,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, paymentId));

      const [pendingChange] = await tx
        .select()
        .from(reservationChanges)
        .where(
          and(
            eq(reservationChanges.reservationId, id),
            or(
              eq(reservationChanges.paymentId, paymentId),
              sql`${reservationChanges.id}::text = ${pay.note ?? ''}`,
            ),
          ),
        )
        .limit(1);
      if (pendingChange) {
        const activeChange = [
          'awaiting_payment',
          'awaiting_transfer',
          'awaiting_verification',
          'payment_failed',
        ].includes(pendingChange.status);
        const canApply =
          ['pending', 'confirmed'].includes(res.status) &&
          activeChange &&
          (!pendingChange.paymentId || pendingChange.paymentId === paymentId) &&
          pendingChange.holdExpiresAt.getTime() > Date.now() &&
          verifiedMinor >= pendingChange.amountDueMinor;
        const available = canApply
          ? await findAvailableRoom(
              res.roomTypeId,
              pendingChange.checkIn,
              pendingChange.checkOut,
              tx,
              id,
              pendingChange.newRoomId ?? undefined,
            )
          : null;
        const refundDue = available
          ? verifiedMinor - pendingChange.amountDueMinor
          : verifiedMinor;
        if (refundDue > 0)
          await insertRefundPayment(tx, {
            reservationId: id,
            originalPaymentId: paymentId,
            amountMinor: refundDue,
            method: 'manual_bank',
            provider: 'bank_transfer',
            status: 'pending',
            reason: available
              ? 'Excess bank transfer for a date change'
              : 'Bank transfer received without applying the date change',
          });
        if (!available) {
          if (
            activeChange &&
            (!pendingChange.paymentId || pendingChange.paymentId === paymentId)
          )
            await tx
              .update(reservationChanges)
              .set({ status: 'cancelled', updatedAt: new Date() })
              .where(eq(reservationChanges.id, pendingChange.id));
          await recomputeReservationFinancials(tx, id, res.totalMinor);
          await tx.insert(auditLogs).values({
            actorId: staffId,
            actorRole: staffRole,
            entity: 'reservation_payment',
            entityId: paymentId,
            action: 'verify_transfer',
            reason: 'Bank transfer received; date change not applied',
            changes: { verifiedMinor, changeId: pendingChange.id, refundDue },
          });
          const [updated] = await tx
            .select()
            .from(reservations)
            .where(eq(reservations.id, id))
            .limit(1);
          return updated;
        }
        const stored = await loadStoredReservation(res.reference, tx);
        if (!stored) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
        const changeBreakdown =
          pendingChange.breakdown as unknown as Parameters<
            typeof applyStayChange
          >[1]['breakdown'];
        stored.roomId = available.id;
        applyStayChange(stored, {
          checkIn: pendingChange.checkIn,
          checkOut: pendingChange.checkOut,
          breakdown: changeBreakdown,
          totalMinor: pendingChange.totalMinor,
          paidDeltaMinor: verifiedMinor,
          policy: pendingChange.policy as unknown as Parameters<
            typeof applyStayChange
          >[1]['policy'],
        });
        await replaceReservationExtras(stored.id, changeBreakdown.extras, tx);
        stored.pendingChange = null;
        await tx
          .delete(reservationNights)
          .where(eq(reservationNights.reservationId, id));
        if (changeBreakdown.lines.length > 0)
          await tx.insert(reservationNights).values(
            changeBreakdown.lines.map((line) => ({
              reservationId: id,
              date: line.date,
              rateMinor: line.rateMinor,
            })),
          );
        await tx
          .update(reservationChanges)
          .set({
            status: 'completed',
            paymentId,
            updatedAt: new Date(),
          })
          .where(eq(reservationChanges.id, pendingChange.id));
        await saveStoredReservation(stored, tx);
        if (res.guestEmail) {
          await tx.insert(notificationLogs).values({
            reservationId: id,
            templateKey: 'booking_changed',
            channel: 'email',
            recipient: res.guestEmail,
            subject: `Your Booking Dates Have Changed: ${res.reference}`,
            status: 'queued',
            dedupeKey: `${res.reference}:dates_changed:${Date.now()}`,
          });
        }
        const [updated] = await tx
          .select()
          .from(reservations)
          .where(eq(reservations.id, id))
          .limit(1);
        if (!updated) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
        await tx.insert(auditLogs).values({
          actorId: staffId,
          actorRole: staffRole,
          entity: 'reservation_payment',
          entityId: paymentId,
          action: 'verify_transfer',
          reason: note || 'Verified bank transfer payment',
          changes: { verifiedMinor, changeId: pendingChange.id, refundDue },
        });
        return updated;
      }
      // The money arrived, but the closed booking must not be reopened or changed.
      if (closed) {
        await recomputeReservationFinancials(tx, id, res.totalMinor);
        await tx.insert(auditLogs).values({
          actorId: staffId,
          actorRole: staffRole,
          entity: 'reservation_payment',
          entityId: paymentId,
          action: 'verify_transfer',
          reason: note || 'Verified bank transfer for a closed reservation',
          changes: { verifiedMinor, reservationStatus: res.status },
        });
        const [updated] = await tx
          .select()
          .from(reservations)
          .where(eq(reservations.id, id))
          .limit(1);
        return updated;
      }

      const excess = Math.max(
        0,
        verifiedMinor -
          balanceFromLedger(
            res.totalMinor,
            res.amountPaidMinor,
            res.amountRefundedMinor,
          ),
      );
      if (excess > 0)
        await insertRefundPayment(tx, {
          reservationId: id,
          originalPaymentId: paymentId,
          amountMinor: excess,
          method: 'manual_bank',
          provider: 'bank_transfer',
          status: 'pending',
          reason: 'Excess transfer after another receipt',
        });
      const ledger = await recomputeReservationFinancials(
        tx,
        id,
        res.totalMinor,
      );
      const shouldConfirm = shouldConfirmAfterPayment(res, ledger);
      const [updated] = await tx
        .update(reservations)
        .set({
          status: shouldConfirm ? 'confirmed' : res.status,
          confirmedAt: shouldConfirm ? new Date() : res.confirmedAt,
          confirmedBy: shouldConfirm ? staffId : res.confirmedBy,
          updatedAt: new Date(),
        })
        .where(eq(reservations.id, id))
        .returning();
      if (shouldConfirm) {
        await tx.insert(reservationStatusHistory).values({
          reservationId: id,
          fromStatus: 'pending',
          toStatus: 'confirmed',
          reason: 'Bank transfer verified by staff',
          changedBy: staffId,
        });
        if (res.guestEmail) {
          await tx.insert(notificationLogs).values({
            reservationId: id,
            templateKey: 'booking_confirmation',
            channel: 'email',
            recipient: res.guestEmail,
            subject: `Bank Transfer Verified - Booking Confirmed (${res.reference})`,
            status: 'queued',
            dedupeKey: `${res.reference}:transfer_verified:${Date.now()}`,
          });
        }
      }
      await tx.insert(auditLogs).values({
        actorId: staffId,
        actorRole: staffRole,
        entity: 'reservation_payment',
        entityId: paymentId,
        action: 'verify_transfer',
        reason: note || 'Verified bank transfer payment',
        changes: { verifiedMinor },
      });
      return updated;
    } else {
      if (!reason || reason.trim().length < 3) {
        throw new Error(ERROR_MESSAGES.REJECTION_REASON_REQUIRED);
      }
      await tx
        .update(payments)
        .set({
          status: 'failed',
          note: `Rejected by staff: ${reason}`,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, paymentId));
      // A closed stay cannot resume a date change or accept a replacement proof.
      if (!closed && pay.note)
        await tx
          .update(reservationChanges)
          .set({
            status: 'payment_failed',
            paymentId,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(reservationChanges.id, pay.note),
              eq(reservationChanges.reservationId, id),
            ),
          );
      if (!closed && res.guestEmail) {
        await tx.insert(notificationLogs).values({
          reservationId: id,
          templateKey: 'transfer_rejected',
          channel: 'email',
          recipient: res.guestEmail,
          subject: `Payment Verification Issue - ${res.reference}`,
          status: 'queued',
          dedupeKey: `${res.reference}:transfer_rejected:${Date.now()}`,
        });
      }
      await tx.insert(auditLogs).values({
        actorId: staffId,
        actorRole: staffRole,
        entity: 'reservation_payment',
        entityId: paymentId,
        action: 'reject_transfer',
        reason,
        changes: {
          status: 'failed',
          rejectionReason: reason,
          internalNote: note?.trim() || null,
          reservationStatus: res.status,
        },
      });
      return res;
    }
  });
}
export async function approveOrDeclineBooking(
  id: string,
  version: string,
  action: 'approve' | 'decline',
  reason: string | undefined,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    if (
      res.status !== 'pending' ||
      res.confirmationMode !== 'manual_approval'
    ) {
      throw new Error(ERROR_MESSAGES.ONLY_PENDING_APPROVAL);
    }
    if (action === 'approve') {
      if (
        res.paymentMode !== 'pay_at_hotel' &&
        res.amountPaidMinor - res.amountRefundedMinor <
          Math.min(res.totalMinor, res.depositRequiredMinor || res.totalMinor)
      )
        throw new Error('Verify the required payment before approval.');
      const [updated] = await tx
        .update(reservations)
        .set({
          status: 'confirmed',
          confirmedAt: new Date(),
          confirmedBy: staffId,
          updatedAt: new Date(),
        })
        .where(eq(reservations.id, id))
        .returning();
      await tx.insert(reservationStatusHistory).values({
        reservationId: id,
        fromStatus: 'pending',
        toStatus: 'confirmed',
        reason: reason || 'Booking approved by hotel staff',
        changedBy: staffId,
      });
      await tx.insert(auditLogs).values({
        actorId: staffId,
        actorRole: staffRole,
        entity: 'reservation',
        entityId: id,
        action: 'approve_booking',
        reason: reason || 'Approved reservation in manual confirmation mode',
      });
      if (res.guestEmail) {
        await tx.insert(notificationLogs).values({
          reservationId: id,
          templateKey: 'booking_approved',
          channel: 'email',
          recipient: res.guestEmail,
          subject: `Your Booking at Quill Apartments is Approved (${res.reference})`,
          status: 'queued',
          dedupeKey: `${res.reference}:approved:${Date.now()}`,
        });
      }
      return updated;
    } else {
      if (!reason || reason.trim().length < 3) {
        throw new Error(ERROR_MESSAGES.DECLINE_REASON_REQUIRED);
      }
      // This path is not a refund decision. A paid request must go through
      // cancellation with an explicit review of the existing refund terms.
      if (res.amountPaidMinor > res.amountRefundedMinor) {
        throw new Error(ERROR_MESSAGES.PAID_DECLINE_REQUIRES_CANCELLATION);
      }
      const [updated] = await tx
        .update(reservations)
        .set({
          status: 'cancelled',
          balanceMinor: 0,
          cancelledAt: new Date(),
          cancellationReason: `Declined: ${reason}`,
          updatedAt: new Date(),
        })
        .where(eq(reservations.id, id))
        .returning();
      await tx.insert(reservationStatusHistory).values({
        reservationId: id,
        fromStatus: 'pending',
        toStatus: 'cancelled',
        reason: `Booking declined: ${reason}`,
        changedBy: staffId,
      });
      await tx.insert(auditLogs).values({
        actorId: staffId,
        actorRole: staffRole,
        entity: 'reservation',
        entityId: id,
        action: 'decline_booking',
        reason,
      });
      if (res.guestEmail) {
        await tx.insert(notificationLogs).values({
          reservationId: id,
          templateKey: 'booking_declined',
          channel: 'email',
          recipient: res.guestEmail,
          subject: `Reservation Update: ${res.reference}`,
          status: 'queued',
          dedupeKey: `${res.reference}:declined:${Date.now()}`,
        });
      }
      return updated;
    }
  });
}
export async function quoteStaffDateChange(
  stored: StoredReservation,
  dates: { checkIn: ISODate; checkOut: ISODate },
) {
  const clock = zonedClock(new Date(), stored.snapshot.times.timeZone);
  const quote = await buildCheckoutQuote(
    {
      room: stored.roomSlug,
      checkIn: dates.checkIn,
      checkOut: dates.checkOut,
      adults: stored.stay.adults,
      children: stored.stay.children,
      excludeReservationId: stored.id,
      extraBed: stored.stay.extraBed,
      extras: stored.extras,
    },
    { staffPricing: true },
  );
  if (quote.status !== 'ok')
    throw new Error(ERROR_MESSAGES.QUOTE_NEW_STAY_FAILED(quote.status));
  const dueNowMinor =
    stored.mode === 'full'
      ? quote.breakdown.totalMinor
      : stored.mode === 'deposit'
        ? Math.min(stored.totals.dueNowMinor, quote.breakdown.totalMinor)
        : 0;
  quote.payment = {
    ...quote.payment,
    mode: stored.mode,
    dueNowMinor,
    balanceAtHotelMinor: quote.breakdown.totalMinor - dueNowMinor,
  };
  const policy = freeDeadline(
    stored.snapshot.policy,
    dates.checkIn,
    stored.snapshot.times.checkIn24,
    clock,
    stored.snapshot.times.timeZone,
  );
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify([
        stored.id,
        stored.version,
        dates.checkIn,
        dates.checkOut,
        quote.breakdown,
        quote.payment,
        policy,
      ]),
    )
    .digest('hex');
  return { quote: { ...quote, policy }, fingerprint };
}

/**
 * Re-prices and applies an admin date change, moving the room if needed and
 * recording the old/new totals and policy.
 */
export async function changeReservationDates(
  id: string,
  version: string,
  data: changeDatesInput,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select({
        res: reservations,
        roomSlug: roomTypes.slug,
      })
      .from(reservations)
      .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.res.updatedAt, version);
    if (!['pending', 'confirmed'].includes(res.res.status)) {
      throw new Error(ERROR_MESSAGES.CANNOT_CHANGE_DATES_STATUS);
    }
    const targetRoomId = data.roomId ?? res.res.roomId;
    const [targetRoom] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.id, targetRoomId))
      .for('update');
    if (
      !targetRoom ||
      targetRoom.roomTypeId !== res.res.roomTypeId ||
      !targetRoom.isActive ||
      targetRoom.status !== 'active'
    )
      throw new Error(ERROR_MESSAGES.ROOM_REASSIGN_TYPE_MISMATCH);
    const conflictRes = await tx.execute(sql`
      SELECT x.reference FROM reservations x
      WHERE x.room_id = ${targetRoomId}
        AND x.id != ${id}
        AND x.status IN ('pending', 'confirmed', 'checked_in')
        AND daterange(x.check_in, x.check_out, '[)') && daterange(${data.checkIn}::date, ${data.checkOut}::date, '[)')
      LIMIT 1
    `);
    if (conflictRes.rows?.length) {
      throw new Error(ERROR_MESSAGES.ROOM_NOT_AVAILABLE_NEW_DATES);
    }
    const stored = await loadStoredReservation(res.res.reference, tx);
    if (!stored) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    const { quote, fingerprint } = await quoteStaffDateChange(stored, data);
    if (data.quoteFingerprint !== fingerprint)
      throw new Error(ERROR_MESSAGES.RESERVATION_VERSION_CONFLICT);
    if (stored.pendingChange)
      throw new Error(ERROR_MESSAGES.DATE_CHANGE_AWAITING_PAYMENT);
    const b = quote.breakdown;
    await tx
      .delete(reservationNights)
      .where(eq(reservationNights.reservationId, id));
    for (const line of b.lines) {
      await tx.insert(reservationNights).values({
        reservationId: id,
        date: line.date,
        rateMinor: line.rateMinor,
      });
    }
    stored.roomId = targetRoomId;
    applyStayChange(stored, {
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      breakdown: b,
      totalMinor: b.totalMinor,
      paidDeltaMinor: 0,
      policy: quote.policy,
    });
    stored.totals.dueNowMinor = quote.payment.dueNowMinor;
    await saveStoredReservation(stored, tx);
    await replaceReservationExtras(id, b.extras, tx);
    const [updated] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id));
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: id,
      action: 'change_dates',
      reason: 'Stay dates changed by staff',
      changes: {
        fromDates: `${res.res.checkIn} to ${res.res.checkOut}`,
        toDates: `${data.checkIn} to ${data.checkOut}`,
        fromTotalMinor: res.res.totalMinor,
        toTotalMinor: b.totalMinor,
      },
    });
    if (res.res.guestEmail) {
      await tx.insert(notificationLogs).values({
        reservationId: id,
        templateKey: 'booking_changed',
        channel: 'email',
        recipient: res.res.guestEmail,
        subject: `Your Booking Dates Have Changed: ${res.res.reference}`,
        status: 'queued',
        dedupeKey: `${res.res.reference}:dates_changed:${Date.now()}`,
      });
    }
    return updated;
  });
}
/** Cancels a reservation, calculates any refund and records the reason. */
export async function cancelReservationAdmin(
  id: string,
  version: string,
  data: CancelInput,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    if (res.status === 'checked_in') {
      throw new Error(ERROR_MESSAGES.CANNOT_CANCEL_CHECKED_IN);
    }
    if (!['pending', 'confirmed'].includes(res.status)) {
      throw new Error(ERROR_MESSAGES.ONLY_PENDING_CONFIRMED_CANCEL);
    }
    const overrideReason = data.overrideReason?.trim();
    if (overrideReason) {
      if (!can(staffRole, 'payments.refund'))
        throw new Error(
          ERROR_MESSAGES.YOUR_ROLE_DOES_NOT_INCLUDE_THIS_PERMISSION,
        );
      if (overrideReason.length < 3)
        throw new Error(ERROR_MESSAGES.CANCELLATION_OVERRIDE_REASON);
    }

    const netPaid = Math.max(0, res.amountPaidMinor - res.amountRefundedMinor);
    if (data.refundAmountMinor > netPaid) {
      throw new Error(
        ERROR_MESSAGES.REFUND_AMOUNT_EXCEEDS_REFUNDABLE(
          data.refundAmountMinor,
          netPaid,
        ),
      );
    }
    // The amount in a staff request is an acknowledgement of the preview,
    // not permission to forfeit the guest's refund. Recheck under the same
    // reservation lock as cancellation and allocation.
    if (!overrideReason) {
      let policyRefundMinor = 0;
      if (netPaid > 0) {
        const stored = await loadStoredReservation(res.reference, tx);
        if (!stored) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
        policyRefundMinor = previewCancellation(
          stored,
          zonedClock(new Date(), stored.snapshot.times.timeZone),
          await getManageSettings(),
        ).refundMinor;
      }
      if (data.refundAmountMinor !== policyRefundMinor)
        throw new Error(ERROR_MESSAGES.REFUND_PREVIEW_CHANGED);
    }
    if (data.refundAmountMinor > 0)
      await requestReservationRefund(
        tx,
        id,
        data.refundAmountMinor,
        `Cancellation refund: ${data.reason}`,
      );
    const cancelledLedger = await recomputeReservationFinancials(
      tx,
      id,
      res.totalMinor,
    );
    const [updated] = await tx
      .update(reservations)
      .set({
        status: 'cancelled',
        balanceMinor: 0,
        snapshot: {
          ...(res.snapshot as Record<string, unknown>),
          staffRetentionMinor: Math.max(
            0,
            netPaid - (cancelledLedger?.pendingRefundMinor ?? 0),
          ),
        },
        cancelledAt: new Date(),
        cancellationReason: data.reason,
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, id))
      .returning();
    await tx.insert(reservationStatusHistory).values({
      reservationId: id,
      fromStatus: res.status,
      toStatus: 'cancelled',
      reason: data.reason,
      changedBy: staffId,
    });
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: id,
      action: 'cancel',
      reason: data.reason,
      changes: {
        refundAmountMinor: data.refundAmountMinor,
        overrideReason,
        doNotEmailGuest: data.doNotEmailGuest,
      },
    });
    if (!data.doNotEmailGuest && res.guestEmail) {
      await tx.insert(notificationLogs).values({
        reservationId: id,
        templateKey: 'cancellation_notice',
        channel: 'email',
        recipient: res.guestEmail,
        subject: `Booking Cancelled: ${res.reference}`,
        variables: cancellationNoticeVariables({
          guestName: res.guestName,
          reference: res.reference,
          cancelledAt: updated.cancelledAt!,
          refundMinor: data.refundAmountMinor,
          hotel: (
            res.snapshot as {
              hotel?: { name?: string; phoneDisplay?: string };
            } | null
          )?.hotel,
        }),
        status: 'queued',
        dedupeKey: `${res.reference}:cancelled:${Date.now()}`,
      });
    }
    return updated;
  });
}
/** Issues an admin refund, creating the refund payment and ledger entry. */
export async function issueRefundAdmin(
  id: string,
  version: string,
  data: RefundInput,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    const [targetPayment] = await tx
      .select()
      .from(payments)
      .where(
        and(eq(payments.id, data.paymentId), eq(payments.reservationId, id)),
      )
      .limit(1);
    if (!targetPayment) throw new Error(ERROR_MESSAGES.PAYMENT_NOT_FOUND);
    if (targetPayment.status !== 'paid' || targetPayment.type === 'refund') {
      throw new Error(ERROR_MESSAGES.REFUND_ONLY_PAID_PAYMENTS);
    }
    const [priorRefunds] = await tx
      .select({
        total: sql<number>`COALESCE(SUM(amount_minor), 0)`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.refundOfPaymentId, data.paymentId),
          inArray(payments.status, ['pending', 'paid']),
        ),
      );
    const priorRefundedMinor = Number(priorRefunds?.total ?? 0);
    const availableForRefund = Math.max(
      0,
      targetPayment.amountMinor - priorRefundedMinor,
    );
    if (data.amountMinor > availableForRefund) {
      throw new Error(
        ERROR_MESSAGES.REFUND_EXCEEDS_AVAILABLE_BALANCE(
          data.amountMinor,
          availableForRefund,
        ),
      );
    }
    const refundPaymentId = crypto.randomUUID();
    const refundRef = data.reference || createReference();
    const isManual = data.method.startsWith('manual');
    if (!isManual && !isPaymentProviderId(targetPayment.provider))
      throw new Error(ERROR_MESSAGES.MANUAL_REFUND_REQUIRED);
    const refundProvider = isManual
      ? data.method === 'manual_bank'
        ? 'bank_transfer'
        : 'cash'
      : targetPayment.provider;
    await tx.insert(payments).values({
      id: refundPaymentId,
      reservationId: id,
      refundOfPaymentId: data.paymentId,
      reference: refundRef,
      provider: refundProvider,
      type: 'refund',
      status: isManual ? 'paid' : 'pending',
      amountMinor: data.amountMinor,
      currency: 'NGN',
      channel: data.method,
      note: data.reason,
      reconciled: isManual,
      reconciledAt: isManual ? new Date() : null,
      reconciledBy: isManual ? staffId : null,
      paidAt: isManual ? new Date() : null,
    });
    await tx.insert(refunds).values({
      reservationId: id,
      paymentId: refundPaymentId,
      amountMinor: data.amountMinor,
      method: data.method,
      status: isManual ? 'processed' : 'initiated',
      reason: data.reason,
      providerRef: data.reference ?? null,
      processedAt: isManual ? new Date() : null,
    });
    await recomputeReservationFinancials(tx, id, res.totalMinor);
    const [updated] = await tx
      .update(reservations)
      .set({ updatedAt: new Date() })
      .where(eq(reservations.id, id))
      .returning();
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation_payment',
      entityId: refundPaymentId,
      action: 'issue_refund',
      reason: data.reason,
      changes: {
        originalPaymentId: data.paymentId,
        amountMinor: data.amountMinor,
        method: data.method,
      },
    });
    return updated;
  });
}
export async function markReservationNoShow(
  id: string,
  version: string,
  data: NoShowInput,
  staffId: string,
  staffRole: AdminRole,
  today: ISODate,
  executor?: Executor,
) {
  return await reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    verifyVersion(res.updatedAt, version);
    if (res.status !== 'confirmed') {
      throw new Error(ERROR_MESSAGES.ONLY_CONFIRMED_NO_SHOW);
    }
    if (res.checkIn > today) {
      throw new Error(ERROR_MESSAGES.NO_SHOW_TOO_EARLY);
    }
    const refundAmount = data.refundAmountMinor || 0;
    if (refundAmount > 0 && !can(staffRole, 'payments.refund'))
      throw new Error(ERROR_MESSAGES.ADMIN_FORBIDDEN);
    if (refundAmount > 0) {
      await requestReservationRefund(
        tx,
        id,
        refundAmount,
        `No-show refund: ${data.reason || 'Staff override'}`,
      );
    }
    await recomputeReservationFinancials(tx, id, res.totalMinor);
    const [updated] = await tx
      .update(reservations)
      .set({
        status: 'no_show',
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, id))
      .returning();
    await tx.insert(reservationStatusHistory).values({
      reservationId: id,
      fromStatus: 'confirmed',
      toStatus: 'no_show',
      reason: data.reason || 'Guest did not arrive for scheduled stay',
      changedBy: staffId,
    });
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: id,
      action: 'mark_no_show',
      reason: data.reason || 'Marked as no-show',
      changes: {
        refundAmountMinor: refundAmount,
        overrideReason: data.overrideReason,
      },
    });
    return updated;
  });
}
export async function resendReservationConfirmation(
  id: string,
  templateKey: string,
  recipient: string,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return reservationTransaction(id, executor, async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!res) throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    await tx.insert(notificationLogs).values({
      reservationId: id,
      templateKey,
      channel: 'email',
      recipient,
      subject: `Quill Apartments - Reference ${res.reference}`,
      status: 'queued',
      dedupeKey: `${res.reference}:resend_${templateKey}:${Date.now()}`,
    });
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: id,
      action: 'resend_confirmation',
      reason: `Resent ${templateKey} to ${recipient}`,
      changes: { templateKey, recipient },
    });
    return { success: true };
  });
}
/**
 * Creates a booking on behalf of a guest, resolving the room and pricing from
 * the server before writing the reservation and its history.
 */
export async function adminCreateReservation(
  input: CreateReservationInput,
  staffId: string,
  staffRole: AdminRole,
  executor?: Executor,
) {
  return await reservationTransaction(null, executor, async (tx) => {
    if (
      input.paymentChoice.mode === 'record_payment' &&
      !can(staffRole, 'payments.record')
    )
      throw new Error(ERROR_MESSAGES.ADMIN_FORBIDDEN);
    const [rt] = await tx
      .select()
      .from(roomTypes)
      .where(
        and(eq(roomTypes.id, input.roomTypeId), eq(roomTypes.isActive, true)),
      )
      .limit(1);
    if (!rt) throw new Error(ERROR_MESSAGES.ROOM_TYPE_INACTIVE);
    let assignedRoomId = input.roomId;
    if (!assignedRoomId) {
      const available = await findAvailableRoom(
        rt.id,
        input.checkIn,
        input.checkOut,
        tx,
      );
      if (!available) {
        throw new Error(ERROR_MESSAGES.NO_ROOMS_SELECTED_DATES);
      }
      assignedRoomId = available.id;
    } else {
      const conflictRes = await tx.execute(sql`
        SELECT 1 FROM reservations x
        WHERE x.room_id = ${assignedRoomId}
          AND x.status IN ('pending', 'confirmed', 'checked_in')
          AND daterange(x.check_in, x.check_out, '[)') && daterange(${input.checkIn}::date, ${input.checkOut}::date, '[)')
        LIMIT 1
      `);
      if (conflictRes.rows?.length) {
        throw new Error(ERROR_MESSAGES.SELECTED_ROOM_NOT_AVAILABLE);
      }
    }
    const [assigned] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.id, assignedRoomId))
      .for('update');
    if (
      !assigned ||
      assigned.roomTypeId !== rt.id ||
      !assigned.isActive ||
      assigned.status !== 'active'
    )
      throw new Error(ERROR_MESSAGES.ROOM_REASSIGN_TYPE_MISMATCH);
    const quote = await buildCheckoutQuote(
      {
        room: rt.slug,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        adults: input.adults,
        children: input.children,
        extraBed: input.extraBed,
        extras: input.extras,
      },
      { staffPricing: true },
    );
    if (quote.status !== 'ok') {
      throw new Error(
        ERROR_MESSAGES.PRICING_QUOTE_CALCULATION_FAILED(quote.status),
      );
    }
    const subtotalMinor =
      quote.breakdown.roomSubtotalMinor +
      (quote.breakdown.extraBed?.totalMinor ?? 0);
    const serviceChargeMinor = quote.breakdown.serviceChargeMinor;
    const taxMinor = quote.breakdown.taxMinor;
    if (input.discount && staffRole === 'reception')
      throw new Error(ERROR_MESSAGES.RECEPTION_CANNOT_DISCOUNT);
    const [roomDetail, checkoutSettings] = await Promise.all([
      getRoomDetail(rt.slug),
      getCheckoutSettings(),
    ]);
    if (!roomDetail) throw new Error(ERROR_MESSAGES.ROOM_TYPE_NOT_FOUND);
    const adjusted = staffQuote(
      quote,
      input.discount,
      checkoutSettings.depositPercent,
    );
    const { totalMinor } = adjusted.breakdown;
    const totalDiscountMinor = adjusted.breakdown.discount?.amountMinor ?? 0;
    const snapshot = await buildSnapshot(
      roomDetail,
      adjusted,
      checkoutSettings,
    );
    const reference = createReference();
    const nights = nightsBetween(input.checkIn, input.checkOut);
    const reservationId = crypto.randomUUID();
    let initialStatus: 'pending' | 'confirmed' = 'pending';
    let holdExpiresAt: Date | null = null;
    let initialPaidMinor = 0;
    if (input.paymentChoice.mode === 'hold') {
      initialStatus = 'pending';
      holdExpiresAt = new Date(
        Date.now() + input.paymentChoice.holdHours * 3600000,
      );
    } else if (input.paymentChoice.mode === 'record_payment') {
      initialStatus = 'confirmed';
      initialPaidMinor = input.paymentChoice.amountMinor;
    } else if (input.paymentChoice.mode === 'pay_at_hotel') {
      initialStatus = 'confirmed';
    }
    if (
      input.paymentChoice.mode === 'record_payment' &&
      initialPaidMinor > totalMinor
    )
      throw new Error(
        ERROR_MESSAGES.PAYMENT_EXCEEDS_BALANCE(initialPaidMinor, totalMinor),
      );
    const fullyPaid = initialPaidMinor === totalMinor;
    if (input.paymentChoice.mode === 'record_payment' && !fullyPaid)
      throw new Error(
        'Record the full quoted amount or create a hold and add the deposit separately.',
      );
    const paymentMode =
      input.paymentChoice.mode === 'pay_at_hotel'
        ? 'pay_at_hotel'
        : input.paymentChoice.mode === 'hold' &&
            adjusted.payment.mode === 'deposit'
          ? 'deposit_online'
          : 'full_online';
    const depositRequiredMinor =
      paymentMode === 'pay_at_hotel'
        ? 0
        : paymentMode === 'deposit_online'
          ? adjusted.payment.dueNowMinor
          : totalMinor;
    const [res] = await tx
      .insert(reservations)
      .values({
        id: reservationId,
        reference,
        roomId: assignedRoomId,
        roomTypeId: rt.id,
        guestName: input.guest.fullName,
        guestEmail: input.noEmail ? null : input.guest.email || null,
        guestEmailMissing: input.noEmail,
        guestPhone: input.guest.phone,
        guestCountry: input.guest.country || 'NG',
        arrivalTime: input.guest.arrivalTime,
        specialRequests: input.guest.specialRequests,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        adults: input.adults,
        children: input.children,
        nights,
        status: initialStatus,
        bookingSource: input.source,
        paymentMode,
        confirmationMode: 'instant',
        subtotalMinor,
        extrasMinor: quote.breakdown.extras.reduce(
          (sum, e) => sum + e.totalMinor,
          0,
        ),
        discountMinor: totalDiscountMinor,
        serviceChargeMinor,
        taxMinor,
        totalMinor,
        depositRequiredMinor,
        amountPaidMinor: initialPaidMinor,
        balanceMinor: Math.max(0, totalMinor - initialPaidMinor),
        currency: 'NGN',
        holdExpiresAt,
        staffTermsAccepted: true,
        snapshot: snapshot as unknown as Record<string, unknown>,
        confirmedAt: initialStatus === 'confirmed' ? new Date() : null,
        confirmedBy: initialStatus === 'confirmed' ? staffId : null,
        notes: input.internalNotes,
      })
      .returning();
    for (const line of quote.breakdown.lines) {
      await tx.insert(reservationNights).values({
        reservationId,
        date: line.date,
        rateMinor: line.rateMinor,
      });
    }
    await replaceReservationExtras(reservationId, quote.breakdown.extras, tx);
    if (input.paymentChoice.mode === 'record_payment') {
      const pChoice = input.paymentChoice;
      await tx.insert(payments).values({
        reservationId,
        reference: pChoice.reference,
        provider:
          pChoice.method === 'cash'
            ? 'cash'
            : pChoice.method === 'bank_transfer'
              ? 'bank_transfer'
              : 'pos',
        type: fullyPaid ? 'full' : 'deposit',
        status: 'paid',
        amountMinor: pChoice.amountMinor,
        currency: 'NGN',
        channel: pChoice.method,
        note: pChoice.note,
        reconciled: true,
        reconciledAt: new Date(),
        reconciledBy: staffId,
        paidAt: new Date(),
      });
    }
    await tx.insert(reservationStatusHistory).values({
      reservationId,
      fromStatus: null,
      toStatus: initialStatus,
      reason: `Manual reservation created by staff via ${input.source}`,
      changedBy: staffId,
    });
    await tx.insert(auditLogs).values({
      actorId: staffId,
      actorRole: staffRole,
      entity: 'reservation',
      entityId: reservationId,
      action: 'create_manual',
      reason: `Created reservation ${reference}`,
      changes: {
        source: input.source,
        paymentChoice: input.paymentChoice.mode,
        discount: input.discount,
      },
    });
    if (input.enquiryId) {
      await tx
        .update(enquiries)
        .set({
          reservationId: reservationId,
          status: 'converted',
          updatedAt: new Date(),
        })
        .where(eq(enquiries.id, input.enquiryId));
      await tx.insert(auditLogs).values({
        actorId: staffId,
        actorRole: staffRole,
        entity: 'enquiry',
        entityId: input.enquiryId,
        action: 'convert_to_booking',
        reason: `Converted enquiry to reservation ${reference}`,
        changes: {
          reservationId,
          reference,
        },
      });
    }
    if (!input.noEmail && input.guest.email) {
      await tx.insert(notificationLogs).values({
        reservationId,
        templateKey: 'booking_confirmation',
        channel: 'email',
        recipient: input.guest.email,
        subject: `Your Booking at Quill Apartments (${reference})`,
        status: 'queued',
        dedupeKey: `${reference}:created:${Date.now()}`,
      });
    }
    return res;
  });
}
