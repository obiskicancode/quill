/**
 * Reservation persistence and admin workflows: list/detail projections, action
 * availability, room assignment, payments and refunds, stay changes,
 * cancellations, and manual booking creation. Multi-step mutations run in a
 * transaction and record status history, audit logs, and queued notifications
 * alongside the reservation update.
 */
import { and, desc, eq, gte, lte, or, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  auditLogs,
  hotelSettings,
  notificationLogs,
  paymentProofs,
  payments,
  reservationExtras,
  reservationNights,
  reservations,
  reservationStatusHistory,
  roomBlocks,
  rooms,
  roomTypes,
  staffUsers,
} from '@/db/schema';
import { addDays, fromISO } from '@/lib/dates';
import {
  computeBalanceDue,
  computePaymentState,
} from '@/lib/reservations/payment-state';
import type { AdminRole } from '@/types/auth.types';
import type { ISODate } from '@/types/dates.types';
import type {
  AdminAllowedActions,
  ReservationAlertFlags,
  ReservationAuditEntry,
  ReservationDetail,
  ReservationExtraItem,
  ReservationListItem,
  ReservationNeighbors,
  ReservationNightItem,
  ReservationNotificationLogItem,
  ReservationPaymentItem,
  ReservationPolicySnapshot,
  ReservationsListQueryParams,
  ReservationStatusHistoryItem,
} from '@/types/reservation.types';

/** Returns the room-type, room and status options for the reservations filters. */
export async function getFilterOptions() {
  const [types, allRooms] = await Promise.all([
    db
      .select({ id: roomTypes.id, name: roomTypes.name })
      .from(roomTypes)
      .where(eq(roomTypes.isActive, true))
      .orderBy(roomTypes.sortOrder, roomTypes.name),
    db
      .select({
        id: rooms.id,
        roomNumber: rooms.roomNumber,
        roomTypeId: rooms.roomTypeId,
      })
      .from(rooms)
      .where(eq(rooms.isActive, true))
      .orderBy(rooms.roomNumber),
  ]);
  return { roomTypes: types, rooms: allRooms };
}
function buildWhereConditions(
  params: ReservationsListQueryParams,
  today: ISODate,
) {
  const conditions = [];
  // 1. Search Query
  if (params.q && params.q.trim().length > 0) {
    const rawQ = params.q.trim();
    const queryTerm = `%${rawQ}%`;
    const cleanPhone = `%${rawQ.replace(/[^0-9+]/g, '')}%`;
    conditions.push(
      or(
        sql`${reservations.reference} ILIKE ${queryTerm}`,
        sql`${reservations.guestName} ILIKE ${queryTerm}`,
        sql`${reservations.guestEmail} ILIKE ${queryTerm}`,
        sql`${reservations.guestPhone} ILIKE ${queryTerm}`,
        cleanPhone.length > 3
          ? sql`regexp_replace(${reservations.guestPhone}, '[^0-9+]', '', 'g') ILIKE ${cleanPhone}`
          : undefined,
        sql`${rooms.roomNumber} ILIKE ${queryTerm}`,
      ),
    );
  }
  // 2. Status multi-select
  if (params.status && params.status.length > 0) {
    conditions.push(
      sql`${reservations.status} = ANY(ARRAY[${sql.join(
        params.status.map((s) => sql`${s}`),
        sql`, `,
      )}]::reservation_status[])`,
    );
  }
  // 3. Date field filter
  if (params.dateField) {
    const field =
      params.dateField === 'check_out'
        ? reservations.checkOut
        : params.dateField === 'created_at'
          ? reservations.createdAt
          : reservations.checkIn;
    if (params.from) {
      if (params.dateField === 'created_at') {
        conditions.push(gte(field, new Date(`${params.from}T00:00:00Z`)));
      } else {
        conditions.push(sql`${field} >= ${params.from}::date`);
      }
    }
    if (params.to) {
      if (params.dateField === 'created_at') {
        conditions.push(lte(field, new Date(`${params.to}T23:59:59Z`)));
      } else {
        conditions.push(sql`${field} <= ${params.to}::date`);
      }
    }
  }
  // 4. Room & RoomType
  if (params.roomTypeId) {
    conditions.push(eq(reservations.roomTypeId, params.roomTypeId));
  }
  if (params.roomId) {
    conditions.push(eq(reservations.roomId, params.roomId));
  }
  // 5. Booking source
  if (params.source) {
    conditions.push(eq(reservations.bookingSource, params.source));
  }
  // 6. Payment state
  if (params.paymentState) {
    if (params.paymentState === 'refunded') {
      conditions.push(sql`${reservations.amountRefundedMinor} > 0`);
    } else if (params.paymentState === 'fully_paid') {
      conditions.push(
        sql`${reservations.amountPaidMinor} >= ${reservations.totalMinor} AND ${reservations.totalMinor} > 0 AND ${reservations.amountRefundedMinor} = 0`,
      );
    } else if (params.paymentState === 'deposit_paid') {
      conditions.push(
        sql`${reservations.amountPaidMinor} > 0 AND ${reservations.amountPaidMinor} < ${reservations.totalMinor} AND ${reservations.amountRefundedMinor} = 0`,
      );
    } else if (params.paymentState === 'unpaid') {
      conditions.push(
        sql`${reservations.amountPaidMinor} = 0 AND ${reservations.amountRefundedMinor} = 0`,
      );
    }
  }
  // 7. Quick filters
  if (params.filter) {
    if (params.filter === 'arriving_today') {
      conditions.push(
        and(
          eq(reservations.checkIn, today),
          sql`${reservations.status} IN ('confirmed', 'pending')`,
        ),
      );
    } else if (params.filter === 'departing_today') {
      conditions.push(
        and(
          eq(reservations.checkOut, today),
          eq(reservations.status, 'checked_in'),
        ),
      );
    } else if (params.filter === 'in_house') {
      conditions.push(
        sql`(${reservations.status} = 'checked_in' OR (${reservations.status} = 'confirmed' AND ${reservations.checkIn} <= ${today}::date AND ${reservations.checkOut} > ${today}::date))`,
      );
    } else if (params.filter === 'needs_attention') {
      const twoDaysLater = addDays(today, 2);
      conditions.push(
        or(
          sql`EXISTS (SELECT 1 FROM payments WHERE payments.reservation_id = ${reservations.id} AND payments.provider = 'bank_transfer' AND payments.status = 'pending')`,
          sql`(${reservations.confirmationMode} = 'manual_approval' AND ${reservations.status} = 'pending')`,
          sql`(${reservations.status} IN ('confirmed', 'pending') AND ${reservations.balanceMinor} > 0 AND ${reservations.checkIn} >= ${today}::date AND ${reservations.checkIn} <= ${twoDaysLater}::date)`,
        ),
      );
    }
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}
/** Lists reservations for the admin table with filters and pagination. */
export async function getReservationsAdminList(
  params: ReservationsListQueryParams,
  today: ISODate,
  canViewGuestContact = true,
) {
  const where = buildWhereConditions(params, today);
  // Sort order allow-list
  const sortMap = {
    check_in: reservations.checkIn,
    created_at: reservations.createdAt,
    total_minor: reservations.totalMinor,
    guest_name: reservations.guestName,
  };
  const selectedSort = sortMap[params.sort] ?? reservations.checkIn;
  const orderDirection =
    params.order === 'desc' ? desc(selectedSort) : selectedSort;
  // Total count
  const countQuery = db
    .select({ count: sql<number>`count(*)::int` })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id));
  if (where) {
    countQuery.where(where);
  }
  const countResult = await countQuery;
  const total = countResult[0]?.count ?? 0;
  // Paginated Rows
  const rowsQuery = db
    .select({
      id: reservations.id,
      reference: reservations.reference,
      guestName: reservations.guestName,
      guestPhone: reservations.guestPhone,
      guestEmail: reservations.guestEmail,
      roomTypeId: reservations.roomTypeId,
      roomTypeName: roomTypes.name,
      roomId: reservations.roomId,
      roomNumber: rooms.roomNumber,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      nights: reservations.nights,
      adults: reservations.adults,
      children: reservations.children,
      status: reservations.status,
      totalMinor: reservations.totalMinor,
      amountPaidMinor: reservations.amountPaidMinor,
      amountRefundedMinor: reservations.amountRefundedMinor,
      balanceMinor: reservations.balanceMinor,
      bookingSource: reservations.bookingSource,
      createdAt: reservations.createdAt,
      updatedAt: reservations.updatedAt,
      arrivalTime: reservations.arrivalTime,
    })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id));
  if (where) {
    rowsQuery.where(where);
  }
  const rawRows = await rowsQuery
    .orderBy(orderDirection, desc(reservations.createdAt))
    .limit(params.pageSize)
    .offset((params.page - 1) * params.pageSize);
  const rows: ReservationListItem[] = rawRows.map((r) => {
    const paymentState = computePaymentState(
      r.totalMinor,
      r.amountPaidMinor,
      r.amountRefundedMinor,
    );
    const balanceMinor = computeBalanceDue(
      r.totalMinor,
      r.amountPaidMinor,
      r.amountRefundedMinor,
      r.status,
    );
    return {
      id: r.id,
      reference: r.reference,
      guestName: r.guestName,
      guestPhone: canViewGuestContact ? r.guestPhone : null,
      guestEmail: canViewGuestContact ? r.guestEmail : null,
      roomTypeId: r.roomTypeId,
      roomTypeName: r.roomTypeName,
      roomId: r.roomId,
      roomNumber: r.roomNumber,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      nights: r.nights,
      adults: r.adults,
      children: r.children,
      status: r.status,
      paymentState,
      totalMinor: r.totalMinor,
      amountPaidMinor: r.amountPaidMinor,
      amountRefundedMinor: r.amountRefundedMinor,
      balanceMinor,
      bookingSource: r.bookingSource,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      arrivalTime: r.arrivalTime,
    };
  });
  return {
    rows,
    total,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
  };
}
/**
 * Derives which admin actions are currently permitted from the reservation
 * status, payment state and the caller's role.
 */
export function computeAllowedActions(
  res: typeof reservations.$inferSelect,
  role: AdminRole,
  today: ISODate,
  hasPendingProof: boolean,
  balanceMinor: number,
): AdminAllowedActions {
  const isManagerOrOwner = role === 'owner' || role === 'manager';
  const isPending = res.status === 'pending';
  const isConfirmed = res.status === 'confirmed';
  const isCheckedIn = res.status === 'checked_in';
  const isCheckedOut = res.status === 'checked_out';
  const isCancelled = res.status === 'cancelled';
  const isExpired = res.status === 'expired';
  const isNoShow = res.status === 'no_show';
  // 1. Edit Details: allowed in any status except cancelled and expired. Reception can edit details and email.
  const editDetailsAllowed = !isCancelled && !isExpired;
  // 2. Reassign Room: same room type only. Allowed for pending, confirmed, and checked_in.
  const reassignRoomAllowed = isPending || isConfirmed || isCheckedIn;
  // 3. Change Dates: pending or confirmed, before check-in. Manager and owner only.
  let changeDatesAllowed = false;
  let changeDatesReason: string | undefined;
  if (!isManagerOrOwner) {
    changeDatesReason = ERROR_MESSAGES.ONLY_MANAGERS_CHANGE_DATES;
  } else if (!isPending && !isConfirmed) {
    changeDatesReason = ERROR_MESSAGES.DATES_ONLY_PENDING_CONFIRMED;
  } else if (res.checkIn < today) {
    changeDatesReason = ERROR_MESSAGES.CANNOT_CHANGE_DATES_PAST;
  } else {
    changeDatesAllowed = true;
  }
  // 4. Cancel: pending or confirmed before check-in. Checked-in stays can only be ended through check-out. Manager/Owner.
  let cancelAllowed = false;
  let cancelReason: string | undefined;
  if (!isManagerOrOwner) {
    cancelReason = ERROR_MESSAGES.ONLY_MANAGERS_CANCEL;
  } else if (isCheckedIn) {
    cancelReason = ERROR_MESSAGES.CHECKED_IN_MUST_CHECKOUT;
  } else if (!isPending && !isConfirmed) {
    cancelReason = ERROR_MESSAGES.ONLY_PENDING_CONFIRMED_RESERVATIONS_CANCEL;
  } else {
    cancelAllowed = true;
  }
  // 5. Record Payment: manager and owner only.
  let recordPaymentAllowed = false;
  let recordPaymentReason: string | undefined;
  if (!isManagerOrOwner) {
    recordPaymentReason = ERROR_MESSAGES.ONLY_MANAGERS_RECORD_PAYMENTS;
  } else if (isCancelled || isExpired) {
    recordPaymentReason = ERROR_MESSAGES.CANNOT_RECORD_PAYMENT_CANCELLED;
  } else if (balanceMinor <= 0 && !isPending) {
    recordPaymentReason = ERROR_MESSAGES.RESERVATION_FULLY_PAID;
  } else {
    recordPaymentAllowed = true;
  }
  // 6. Refund: manager and owner only, against paid payment.
  let refundAllowed = false;
  let refundReason: string | undefined;
  if (!isManagerOrOwner) {
    refundReason = ERROR_MESSAGES.ONLY_MANAGERS_ISSUE_REFUNDS;
  } else if (res.amountPaidMinor <= res.amountRefundedMinor) {
    refundReason = ERROR_MESSAGES.NO_REFUNDABLE_BALANCE;
  } else {
    refundAllowed = true;
  }
  // 7. Verify Bank Transfer: manager and owner only.
  let verifyTransferAllowed = false;
  let verifyTransferReason: string | undefined;
  if (!isManagerOrOwner) {
    verifyTransferReason =
      'Only managers and owners can verify bank transfers.';
  } else if (!hasPendingProof) {
    verifyTransferReason =
      'No pending bank transfer proof awaiting verification.';
  } else {
    verifyTransferAllowed = true;
  }
  // 8. Approve: manager and owner only.
  let approveAllowed = false;
  let approveReason: string | undefined;
  if (!isManagerOrOwner) {
    approveReason = ERROR_MESSAGES.ONLY_MANAGERS_APPROVE;
  } else if (!isPending || res.confirmationMode !== 'manual_approval') {
    approveReason = ERROR_MESSAGES.RESERVATION_NOT_AWAITING_APPROVAL;
  } else {
    approveAllowed = true;
  }
  // 9. Decline: manager and owner only.
  let declineAllowed = false;
  let declineReason: string | undefined;
  if (!isManagerOrOwner) {
    declineReason = ERROR_MESSAGES.ONLY_MANAGERS_DECLINE;
  } else if (!isPending || res.confirmationMode !== 'manual_approval') {
    declineReason = ERROR_MESSAGES.RESERVATION_NOT_AWAITING_APPROVAL;
  } else {
    declineAllowed = true;
  }
  // 10. Mark No-Show: reception, manager, owner. Confirmed reservations after check-in date has begun.
  let noShowAllowed = false;
  let noShowReason: string | undefined;
  if (!isConfirmed) {
    noShowReason = ERROR_MESSAGES.ONLY_CONFIRMED_RESERVATIONS_NO_SHOW;
  } else if (res.checkIn > today) {
    noShowReason = ERROR_MESSAGES.NO_SHOW_ON_OR_AFTER_ARRIVAL;
  } else {
    noShowAllowed = true;
  }
  // 11. Resend Confirmation: reception, manager, owner.
  let resendAllowed = false;
  let resendReason: string | undefined;
  if (isPending && res.confirmationMode === 'manual_approval') {
    resendReason = ERROR_MESSAGES.CONFIRMATION_BLOCKED_APPROVAL;
  } else if (isExpired) {
    resendReason = ERROR_MESSAGES.CONFIRMATION_EXPIRED_HOLD;
  } else {
    resendAllowed = true;
  }
  // 12. Check In:
  let checkInAllowed = false;
  let checkInReason: string | undefined;
  if (isCheckedIn) {
    checkInReason = ERROR_MESSAGES.GUEST_ALREADY_CHECKED_IN;
  } else if (isCheckedOut || isCancelled || isExpired || isNoShow) {
    checkInReason = ERROR_MESSAGES.RESERVATION_COMPLETED_OR_CANCELLED;
  } else if (!isConfirmed) {
    checkInReason = ERROR_MESSAGES.CHECKIN_REQUIRES_CONFIRMATION;
  } else if (res.checkIn > today) {
    checkInReason = ERROR_MESSAGES.CHECKIN_ON_OR_AFTER_ARRIVAL;
  } else {
    checkInAllowed = true;
  }
  // 13. Check Out:
  let checkOutAllowed = false;
  let checkOutReason: string | undefined;
  if (!isCheckedIn) {
    checkOutReason = ERROR_MESSAGES.CHECKOUT_REQUIRES_CHECKIN;
  } else {
    checkOutAllowed = true;
  }
  return {
    edit_details: {
      allowed: editDetailsAllowed,
      reason: editDetailsAllowed
        ? undefined
        : ERROR_MESSAGES.CANNOT_EDIT_INACTIVE_BOOKING,
    },
    reassign_room: {
      allowed: reassignRoomAllowed,
      reason: reassignRoomAllowed
        ? undefined
        : ERROR_MESSAGES.ROOM_REASSIGN_INACTIVE,
    },
    change_dates: { allowed: changeDatesAllowed, reason: changeDatesReason },
    cancel: { allowed: cancelAllowed, reason: cancelReason },
    record_payment: {
      allowed: recordPaymentAllowed,
      reason: recordPaymentReason,
    },
    refund: { allowed: refundAllowed, reason: refundReason },
    verify_bank_transfer: {
      allowed: verifyTransferAllowed,
      reason: verifyTransferReason,
    },
    approve: { allowed: approveAllowed, reason: approveReason },
    decline: { allowed: declineAllowed, reason: declineReason },
    no_show: { allowed: noShowAllowed, reason: noShowReason },
    resend_confirmation: { allowed: resendAllowed, reason: resendReason },
    check_in: { allowed: checkInAllowed, reason: checkInReason },
    check_out: { allowed: checkOutAllowed, reason: checkOutReason },
  };
}
/** Loads the full admin detail projection for one reservation. */
export async function getReservationAdminDetail(
  idOrRef: string,
  today: ISODate,
  permissions: {
    canViewGuestContact: boolean;
    canViewPayments: boolean;
  },
  now: Date = new Date(),
  userRole: AdminRole = 'manager',
): Promise<ReservationDetail | null> {
  const isUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idOrRef,
    );
  const [resRow] = await db
    .select({
      res: reservations,
      roomNumber: rooms.roomNumber,
      roomStatus: rooms.status,
      roomTypeName: roomTypes.name,
      extraBedAvailable: roomTypes.extraBedAvailable,
    })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
    .where(
      isUUID
        ? eq(reservations.id, idOrRef)
        : eq(reservations.reference, idOrRef),
    )
    .limit(1);
  if (!resRow) return null;
  const { res, roomNumber, roomStatus, roomTypeName, extraBedAvailable } =
    resRow;
  // Parallel fetch relations
  const [
    nightsRaw,
    extrasRaw,
    historyRaw,
    paymentsRaw,
    notificationsRaw,
    auditRaw,
    settings,
    conflictingBlocks,
  ] = await Promise.all([
    db
      .select()
      .from(reservationNights)
      .where(eq(reservationNights.reservationId, res.id))
      .orderBy(reservationNights.date),
    db
      .select()
      .from(reservationExtras)
      .where(eq(reservationExtras.reservationId, res.id))
      .orderBy(reservationExtras.createdAt),
    db
      .select({
        id: reservationStatusHistory.id,
        fromStatus: reservationStatusHistory.fromStatus,
        toStatus: reservationStatusHistory.toStatus,
        reason: reservationStatusHistory.reason,
        changedBy: reservationStatusHistory.changedBy,
        createdAt: reservationStatusHistory.createdAt,
        staffFirstName: staffUsers.firstName,
        staffLastName: staffUsers.lastName,
        staffRole: staffUsers.role,
      })
      .from(reservationStatusHistory)
      .leftJoin(
        staffUsers,
        eq(reservationStatusHistory.changedBy, staffUsers.id),
      )
      .where(eq(reservationStatusHistory.reservationId, res.id))
      .orderBy(desc(reservationStatusHistory.createdAt)),
    permissions.canViewPayments
      ? db
          .select({
            payment: payments,
            proof: paymentProofs,
          })
          .from(payments)
          .leftJoin(paymentProofs, eq(paymentProofs.paymentId, payments.id))
          .where(eq(payments.reservationId, res.id))
          .orderBy(desc(payments.createdAt))
      : Promise.resolve([]),
    db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.reservationId, res.id))
      .orderBy(desc(notificationLogs.createdAt)),
    permissions.canViewPayments
      ? db
          .select({
            id: auditLogs.id,
            action: auditLogs.action,
            reason: auditLogs.reason,
            changes: auditLogs.changes,
            createdAt: auditLogs.createdAt,
            staffFirstName: staffUsers.firstName,
            staffLastName: staffUsers.lastName,
            actorRole: auditLogs.actorRole,
          })
          .from(auditLogs)
          .leftJoin(staffUsers, eq(auditLogs.actorId, staffUsers.id))
          .where(
            and(
              eq(auditLogs.entity, 'reservation'),
              eq(auditLogs.entityId, res.id),
            ),
          )
          .orderBy(desc(auditLogs.createdAt))
      : Promise.resolve([]),
    db.select().from(hotelSettings).where(eq(hotelSettings.id, 1)).limit(1),
    db
      .select({
        id: roomBlocks.id,
        reason: roomBlocks.reason,
      })
      .from(roomBlocks)
      .where(
        and(
          eq(roomBlocks.roomId, res.roomId),
          sql`daterange(${roomBlocks.startDate}, ${roomBlocks.endDate}, '[)') && daterange(${res.checkIn}::date, ${res.checkOut}::date, '[)')`,
        ),
      ),
  ]);
  const hotelSetting = settings[0];
  // Process Nights & Rate Rules
  const nightsList: ReservationNightItem[] = nightsRaw.map((n) => ({
    id: n.id,
    date: n.date,
    rateMinor: n.rateMinor,
    ruleName: null,
  }));
  // Process Extras
  const extrasList: ReservationExtraItem[] = extrasRaw.map((e) => ({
    id: e.id,
    name: e.name,
    quantity: e.quantity,
    unitPriceMinor: e.unitPriceMinor,
    totalMinor: e.totalMinor,
    pricingUnit: e.pricingUnit,
  }));
  // Process Status History
  const statusHistory: ReservationStatusHistoryItem[] = historyRaw.map((h) => {
    let actorName = 'System';
    if (h.staffFirstName || h.staffLastName) {
      actorName = `${h.staffFirstName ?? ''} ${h.staffLastName ?? ''}`.trim();
    } else if (!h.changedBy) {
      actorName = 'Guest';
    }
    return {
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      changedBy: h.changedBy,
      actorName,
      actorRole: h.staffRole ?? null,
      createdAt: h.createdAt.toISOString(),
    };
  });
  // Process Payments (Stripped if !canViewPayments)
  let paymentsList: ReservationPaymentItem[] | null = null;
  if (permissions.canViewPayments) {
    paymentsList = paymentsRaw.map(({ payment: p, proof }) => ({
      id: p.id,
      reference: p.reference,
      provider: p.provider,
      type: p.type,
      status: p.status,
      amountMinor: p.amountMinor,
      providerRef: p.providerRef,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      proofThumbnailUrl: proof
        ? `/api/admin/reservations/${res.id}/proof?paymentId=${p.id}`
        : null,
      proofKey: proof?.storageKey ?? null,
      proofMimeType: proof?.mimeType ?? null,
    }));
  }
  // Process Notifications
  const notifications: ReservationNotificationLogItem[] = notificationsRaw.map(
    (nl) => ({
      id: nl.id,
      templateKey: nl.templateKey,
      channel: nl.channel,
      recipient: permissions.canViewGuestContact
        ? nl.recipient
        : nl.recipient.replace(/(?<=.{2}).(?=.*@)/g, '*'),
      subject: nl.subject,
      status: nl.status,
      error: nl.error,
      sentAt: nl.sentAt ? nl.sentAt.toISOString() : null,
      createdAt: nl.createdAt.toISOString(),
    }),
  );
  // Process Audit Logs
  let auditLogsList: ReservationAuditEntry[] | null = null;
  if (permissions.canViewPayments) {
    auditLogsList = auditRaw.map((a) => ({
      id: a.id,
      action: a.action,
      reason: a.reason,
      actorName:
        `${a.staffFirstName ?? ''} ${a.staffLastName ?? ''}`.trim() || 'System',
      actorRole: a.actorRole,
      changes: a.changes as Record<string, unknown> | null,
      createdAt: a.createdAt.toISOString(),
    }));
  }
  // Policy & Free Cancellation calculation
  const freeHours = hotelSetting?.freeCancellationHours ?? 48;
  const checkInDate = fromISO(res.checkIn);
  const freeCancellationUntilDate = new Date(
    checkInDate.getTime() - freeHours * 60 * 60 * 1000,
  );
  const policySnapshot: ReservationPolicySnapshot = {
    cancellationPolicyType: hotelSetting?.cancellationPolicyType ?? 'moderate',
    freeCancellationHours: freeHours,
    freeCancellationUntil: freeCancellationUntilDate.toISOString(),
    checkInTime: hotelSetting?.checkInTime ?? '14:00',
    checkOutTime: hotelSetting?.checkOutTime ?? '12:00',
    houseRules: hotelSetting?.houseRules ?? [],
  };
  // Alert Flags
  const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);
  const twoDaysLater = addDays(today, 2);
  const hasPendingProof = paymentsRaw.some(
    ({ payment: p }) =>
      p.provider === 'bank_transfer' && p.status === 'pending',
  );
  const alerts: ReservationAlertFlags = {
    bankTransferPendingVerification: hasPendingProof,
    awaitingHotelApproval:
      res.confirmationMode === 'manual_approval' && res.status === 'pending',
    holdExpiringSoon:
      res.status === 'pending' &&
      Boolean(res.holdExpiresAt) &&
      res.holdExpiresAt! > now &&
      res.holdExpiresAt! <= tenMinutesFromNow,
    holdExpired:
      res.status === 'pending' &&
      Boolean(res.holdExpiresAt) &&
      res.holdExpiresAt! <= now,
    balanceDueArrivingSoon:
      res.balanceMinor > 0 &&
      res.status !== 'cancelled' &&
      res.checkIn >= today &&
      res.checkIn <= twoDaysLater,
    roomBlockedOrMaintenance:
      roomStatus === 'maintenance' || conflictingBlocks.length > 0,
    roomBlockedReason:
      roomStatus === 'maintenance'
        ? 'Room is currently flagged in maintenance.'
        : conflictingBlocks[0]?.reason
          ? `Conflicting room block: ${conflictingBlocks[0].reason}`
          : undefined,
    failedNotification: notificationsRaw.some((n) => n.status === 'failed'),
  };
  const paymentState = computePaymentState(
    res.totalMinor,
    res.amountPaidMinor,
    res.amountRefundedMinor,
  );
  const balanceMinor = computeBalanceDue(
    res.totalMinor,
    res.amountPaidMinor,
    res.amountRefundedMinor,
    res.status,
  );
  return {
    id: res.id,
    reference: res.reference,
    guestName: res.guestName,
    guestEmail: permissions.canViewGuestContact ? res.guestEmail : null,
    guestPhone: permissions.canViewGuestContact ? res.guestPhone : null,
    guestCountry: res.guestCountry,
    specialRequests: res.specialRequests,
    notes: res.notes,
    roomTypeId: res.roomTypeId,
    roomTypeName,
    roomId: res.roomId,
    roomNumber,
    checkIn: res.checkIn,
    checkOut: res.checkOut,
    nights: res.nights,
    adults: res.adults,
    children: res.children,
    extraBedAvailable,
    arrivalTime: res.arrivalTime,
    status: res.status,
    bookingSource: res.bookingSource,
    channel: res.channel,
    paymentMode: res.paymentMode,
    confirmationMode: res.confirmationMode,
    subtotalMinor: res.subtotalMinor,
    extrasMinor: res.extrasMinor,
    discountMinor: res.discountMinor,
    taxMinor: res.taxMinor,
    serviceChargeMinor: res.serviceChargeMinor,
    totalMinor: res.totalMinor,
    depositRequiredMinor: res.depositRequiredMinor,
    amountPaidMinor: res.amountPaidMinor,
    amountRefundedMinor: res.amountRefundedMinor,
    balanceMinor,
    currency: res.currency,
    paymentState,
    holdExpiresAt: res.holdExpiresAt ? res.holdExpiresAt.toISOString() : null,
    confirmedAt: res.confirmedAt ? res.confirmedAt.toISOString() : null,
    checkedInAt: res.checkedInAt ? res.checkedInAt.toISOString() : null,
    checkedOutAt: res.checkedOutAt ? res.checkedOutAt.toISOString() : null,
    cancelledAt: res.cancelledAt ? res.cancelledAt.toISOString() : null,
    cancellationReason: res.cancellationReason,
    createdAt: res.createdAt.toISOString(),
    updatedAt: res.updatedAt.toISOString(),
    nightsList,
    extrasList,
    statusHistory,
    payments: paymentsList,
    notifications,
    auditLogs: auditLogsList,
    policySnapshot,
    alerts,
    allowedActions: computeAllowedActions(
      res,
      userRole,
      today,
      hasPendingProof,
      balanceMinor,
    ),
  };
}
/** Finds the previous and next reservation in the current filtered list. */
export async function getReservationNeighbors(
  currentId: string,
  params: ReservationsListQueryParams,
  today: ISODate,
): Promise<ReservationNeighbors> {
  const where = buildWhereConditions(params, today);
  const sortMap = {
    check_in: reservations.checkIn,
    created_at: reservations.createdAt,
    total_minor: reservations.totalMinor,
    guest_name: reservations.guestName,
  };
  const selectedSort = sortMap[params.sort] ?? reservations.checkIn;
  const orderDirection =
    params.order === 'desc' ? desc(selectedSort) : selectedSort;
  const query = db
    .select({ id: reservations.id })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id));
  if (where) query.where(where);
  // Fetch up to 500 IDs in active sequence
  const allIds = await query.orderBy(orderDirection).limit(500);
  const idx = allIds.findIndex((r) => r.id === currentId);
  if (idx === -1) {
    return { prevId: null, nextId: null };
  }
  return {
    prevId: idx > 0 ? allIds[idx - 1].id : null,
    nextId: idx < allIds.length - 1 ? allIds[idx + 1].id : null,
  };
}
/** Records that a staff member viewed a payment proof. */
export async function logProofViewAudit(
  reservationId: string,
  staffUserId: string,
  paymentId?: string,
) {
  await db.insert(auditLogs).values({
    actorId: staffUserId,
    entity: 'reservation_payment_proof',
    entityId: paymentId ?? reservationId,
    action: 'view_proof',
    reason: 'Staff inspected bank transfer proof in lightbox',
    changes: { reservationId, paymentId },
  });
}
/** Records that a staff member exported reservation data. */
export async function logExportAudit(
  staffUserId: string,
  rowCount: number,
  filters: Record<string, unknown>,
) {
  await db.insert(auditLogs).values({
    actorId: staffUserId,
    entity: 'reservations',
    entityId: 'export_csv',
    action: 'export',
    reason: `Exported ${rowCount} reservations to CSV`,
    changes: { rowCount, filters },
  });
}
// Compatibility exports for existing API consumers. Read projections stay in this module.
export {
  listAvailableRoomsForStay,
  updateReservationDetails,
  reassignReservationRoom,
  recordAdminPayment,
  verifyBankTransfer,
  approveOrDeclineBooking,
  changeReservationDates,
  cancelReservationAdmin,
  issueRefundAdmin,
  markReservationNoShow,
  resendReservationConfirmation,
  adminCreateReservation,
} from '@/lib/reservations/admin-commands';
