import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  auditLogs,
  enquiries,
  notificationLogs,
  payments,
  reservationNights,
  reservations,
  reservationStatusHistory,
  roomBlocks,
  rooms,
  roomTypes,
  staffUsers,
} from '@/db/schema';
import { addDays, zonedClock } from '@/lib/dates';
import { getHotelRow } from '@/lib/db/queries/content-data';
import { formatMinor } from '@/lib/format';
import { queueDepartureThankYou } from '@/lib/notifications/guest-events';
import { paymentReportPeriod } from '@/lib/payments/report-period';
import { recomputeReservationFinancials } from '@/lib/reservations/payment-ledger';
import { requestReservationRefund } from '@/lib/reservations/refund-allocation';
import {
  departureSchema,
  type DepartureInput,
} from '@/schemas/departure.schema';
import type {
  ActivityEvent,
  AttentionItem,
  DashboardKpi,
  DashboardReservationRow,
  OccupancyDay,
  RevenueData,
  RevenuePeriod,
  RevenueRange,
} from '@/types/dashboard.types';
import type { ISODate } from '@/types/dates.types';

function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return `${Math.floor(diffDays / 7)}w ago`;
}

/**
 * KPI Definitions applied:
 * - Arrivals today: reservations with check_in = today AND status IN ('confirmed', 'pending')
 * - Departures today: reservations with check_out = today AND status = 'checked_in'
 * - In-house tonight: reservations with status = 'checked_in' OR (status = 'confirmed' AND check_in <= today < check_out)
 * - Occupancy tonight: occupied rooms / sellable rooms (active, not blocked tonight)
 */
export async function getDashboardKpi(today: ISODate): Promise<DashboardKpi> {
  const allActiveRooms = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.isActive, true), eq(rooms.status, 'active')));

  const totalRoomsCount = allActiveRooms.length;

  // Blocked rooms tonight (either maintenance in room status or an active room_block covering today)
  const blockedRows = await db
    .select({ roomId: roomBlocks.roomId })
    .from(roomBlocks)
    .innerJoin(
      rooms,
      and(
        eq(rooms.id, roomBlocks.roomId),
        eq(rooms.isActive, true),
        eq(rooms.status, 'active'),
      ),
    )
    .where(
      and(
        lte(roomBlocks.startDate, today),
        sql`${roomBlocks.endDate} > ${today}::date`,
      ),
    );

  const blockedRoomIds = new Set(blockedRows.map((r) => r.roomId));
  const blockedRoomsCount = blockedRoomIds.size;
  const sellableRoomsCount = Math.max(0, totalRoomsCount - blockedRoomsCount);

  const arrivalsResult = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(reservations)
    .where(
      and(
        eq(reservations.checkIn, today),
        sql`${reservations.status} IN ('confirmed', 'pending')`,
      ),
    );
  const arrivalsToday = arrivalsResult[0]?.count ?? 0;

  const departuresResult = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(reservations)
    .where(
      and(
        eq(reservations.checkOut, today),
        eq(reservations.status, 'checked_in'),
      ),
    );
  const departuresToday = departuresResult[0]?.count ?? 0;

  const inHouseReservations = await db
    .select({ roomId: reservations.roomId })
    .from(reservations)
    .where(
      sql`(${reservations.status} = 'checked_in' OR (${reservations.status} = 'confirmed' AND ${reservations.checkIn} <= ${today}::date AND ${reservations.checkOut} > ${today}::date))`,
    );

  const inHouseTonight = inHouseReservations.length;
  const occupiedRoomIds = new Set(inHouseReservations.map((r) => r.roomId));
  const occupiedRooms = occupiedRoomIds.size;

  const occupancyPercent =
    sellableRoomsCount > 0
      ? Math.min(100, Math.round((occupiedRooms / sellableRoomsCount) * 100))
      : 0;

  return {
    arrivalsToday,
    departuresToday,
    inHouseTonight,
    occupiedRooms,
    sellableRooms: sellableRoomsCount,
    totalRooms: totalRoomsCount,
    blockedRooms: blockedRoomsCount,
    occupancyPercent,
  };
}

/**
 * Needs attention items prioritized list:
 * 1. Bank transfers awaiting verification (oldest age)
 * 2. Reservations awaiting hotel approval (manual approval mode)
 * 3. Holds expiring in the next 10 minutes
 * 4. New enquiries unanswered for more than 24 hours
 * 5. Failed notifications in the last 24 hours
 * 6. Reservations with balance due arriving within 48 hours
 */
export async function getDashboardAttentionItems(
  today: ISODate,
  now: Date = new Date(),
): Promise<AttentionItem[]> {
  const items: AttentionItem[] = [];

  const pendingBankTransfers = await db
    .select({
      id: payments.id,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(
      and(
        eq(payments.provider, 'bank_transfer'),
        sql`${payments.type} != 'refund'`,
        eq(payments.status, 'pending'),
      ),
    )
    .orderBy(payments.createdAt);

  if (pendingBankTransfers.length > 0) {
    const oldest = pendingBankTransfers[0].createdAt;
    items.push({
      type: 'bank_transfer_pending',
      count: pendingBankTransfers.length,
      label: 'Bank transfers awaiting verification',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/payments?status=pending&provider=bank_transfer',
      priority: 1,
    });
  }

  const awaitingApproval = await db
    .select({
      id: reservations.id,
      createdAt: reservations.createdAt,
    })
    .from(reservations)
    .where(
      and(
        eq(reservations.confirmationMode, 'manual_approval'),
        eq(reservations.status, 'pending'),
      ),
    )
    .orderBy(reservations.createdAt);

  if (awaitingApproval.length > 0) {
    const oldest = awaitingApproval[0].createdAt;
    items.push({
      type: 'reservation_awaiting_approval',
      count: awaitingApproval.length,
      label: 'Reservations awaiting hotel approval',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/reservations?status=pending&mode=manual_approval',
      priority: 2,
    });
  }

  const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);
  const expiringHolds = await db
    .select({
      id: reservations.id,
      holdExpiresAt: reservations.holdExpiresAt,
    })
    .from(reservations)
    .where(
      and(
        eq(reservations.status, 'pending'),
        sql`${reservations.holdExpiresAt} IS NOT NULL`,
        sql`${reservations.holdExpiresAt} > ${now.toISOString()}`,
        sql`${reservations.holdExpiresAt} <= ${tenMinutesFromNow.toISOString()}`,
      ),
    )
    .orderBy(reservations.holdExpiresAt);

  if (expiringHolds.length > 0) {
    const oldest = expiringHolds[0].holdExpiresAt!;
    items.push({
      type: 'hold_expiring_soon',
      count: expiringHolds.length,
      label: 'Holds expiring in next 10 minutes',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/reservations?status=pending&expiring=1',
      priority: 3,
    });
  }

  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const unansweredEnquiries = await db
    .select({
      id: enquiries.id,
      createdAt: enquiries.createdAt,
    })
    .from(enquiries)
    .where(
      and(
        eq(enquiries.status, 'new'),
        eq(enquiries.isSpam, false),
        lte(enquiries.createdAt, twentyFourHoursAgo),
      ),
    )
    .orderBy(enquiries.createdAt);

  if (unansweredEnquiries.length > 0) {
    const oldest = unansweredEnquiries[0].createdAt;
    items.push({
      type: 'enquiry_unanswered',
      count: unansweredEnquiries.length,
      label: 'New enquiries unanswered for >24h',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/enquiries?status=new',
      priority: 4,
    });
  }

  const failedNotifications = await db
    .select({
      id: notificationLogs.id,
      createdAt: notificationLogs.createdAt,
    })
    .from(notificationLogs)
    .where(
      and(
        eq(notificationLogs.status, 'failed'),
        sql`${notificationLogs.channel} IN ('email', 'whatsapp')`,
        gte(notificationLogs.createdAt, twentyFourHoursAgo),
      ),
    )
    .orderBy(notificationLogs.createdAt);

  if (failedNotifications.length > 0) {
    const oldest = failedNotifications[0].createdAt;
    items.push({
      type: 'notification_failed',
      count: failedNotifications.length,
      label: 'Failed notifications in last 24h',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/settings?tab=notifications&status=failed',
      priority: 5,
    });
  }

  const twoDaysLater = addDays(today, 2);
  const balanceDueArrivals = await db
    .select({
      id: reservations.id,
      createdAt: reservations.createdAt,
    })
    .from(reservations)
    .where(
      and(
        sql`${reservations.status} IN ('confirmed', 'pending')`,
        sql`${reservations.balanceMinor} > 0`,
        gte(reservations.checkIn, today),
        lte(reservations.checkIn, twoDaysLater),
      ),
    )
    .orderBy(reservations.checkIn, reservations.createdAt);

  if (balanceDueArrivals.length > 0) {
    const oldest = balanceDueArrivals[0].createdAt;
    items.push({
      type: 'balance_due_arriving_soon',
      count: balanceDueArrivals.length,
      label: 'Balance due arriving within 48 hours',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/reservations?balance=due&arriving_soon=1',
      priority: 6,
    });
  }

  const [debt] = await db
    .select({
      count: sql<number>`count(*)::int`,
      oldest: sql<string>`min(${reservations.checkedOutAt})`,
    })
    .from(reservations)
    .where(
      and(
        eq(reservations.status, 'checked_out'),
        sql`${reservations.balanceMinor}>0`,
      ),
    );
  if (debt?.count) {
    const oldest = debt.oldest ? new Date(debt.oldest) : now;
    items.push({
      type: 'departure_balance',
      count: debt.count,
      label: 'Outstanding balances after checkout',
      oldestAge: formatRelativeTime(oldest, now),
      oldestAt: oldest.toISOString(),
      href: '/admin/reservations?filter=needs_attention&status=checked_out',
      priority: 5,
    });
  }
  return items.sort((a, b) => a.priority - b.priority);
}

/**
 * Arrivals today: check_in = today AND status IN ('confirmed', 'pending')
 */
export async function getArrivalsToday(
  today: ISODate,
): Promise<DashboardReservationRow[]> {
  const rows = await db
    .select({
      id: reservations.id,
      reference: reservations.reference,
      guestName: reservations.guestName,
      roomTypeName: roomTypes.name,
      roomNumber: rooms.roomNumber,
      nights: reservations.nights,
      adults: reservations.adults,
      children: reservations.children,
      balanceMinor: reservations.balanceMinor,
      status: reservations.status,
      arrivalTime: reservations.arrivalTime,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
    })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
    .where(
      and(
        eq(reservations.checkIn, today),
        sql`${reservations.status} IN ('confirmed', 'pending')`,
      ),
    )
    .orderBy(reservations.arrivalTime, reservations.guestName);

  return rows;
}

/**
 * Departures today: check_out = today AND status = 'checked_in'
 */
export async function getDeparturesToday(
  today: ISODate,
): Promise<DashboardReservationRow[]> {
  const rows = await db
    .select({
      id: reservations.id,
      reference: reservations.reference,
      guestName: reservations.guestName,
      roomTypeName: roomTypes.name,
      roomNumber: rooms.roomNumber,
      nights: reservations.nights,
      adults: reservations.adults,
      children: reservations.children,
      balanceMinor: reservations.balanceMinor,
      status: reservations.status,
      arrivalTime: reservations.arrivalTime,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
    })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
    .where(
      and(
        eq(reservations.checkOut, today),
        eq(reservations.status, 'checked_in'),
      ),
    )
    .orderBy(reservations.guestName);

  return rows;
}

/**
 * Next 14 days occupancy
 */
export async function getDashboardOccupancy(
  startDate: ISODate,
  days = 14,
): Promise<OccupancyDay[]> {
  const data = await db.execute<{
    date: string;
    sellable: number;
    occupied: number;
    arrivals: number;
    departures: number;
  }>(sql`
with dates as (select ${startDate}::date + n as day from generate_series(0,${days}::integer-1) n),
units as (select id from rooms where is_active and status='active')
select day::text as date,
(select count(*)::int from units u where not exists(select 1 from room_blocks b where b.room_id=u.id and b.start_date<=day and b.end_date>day)) sellable,
count(distinct r.room_id) filter(where r.status in ('confirmed','checked_in') and r.check_out>day and r.room_id in (select id from units))::int occupied,
count(*) filter(where r.status in ('confirmed','checked_in') and r.check_in=day)::int arrivals,
count(*) filter(where r.status in ('checked_in','checked_out') and r.check_out=day)::int departures
from dates left join reservations r on r.check_in<=day and r.check_out>=day group by day order by day`);
  return data.rows.map((r) => ({
    ...r,
    available: Math.max(0, r.sellable - r.occupied),
    occupancyPercent: r.sellable
      ? Math.min(100, Math.round((r.occupied * 100) / r.sellable))
      : 0,
  }));
}

/**
 * Revenue Summary
 * Current and previous period calculation:
 * - payments received: sum of payments paid minus refunds in the range
 * - new bookings count: count of reservations created in range
 * - average nightly rate: revenue / total nights booked in period
 * - cancellations count: cancellations recorded in period
 */
export async function getDashboardRevenue(
  range: RevenueRange,
  today: ISODate,
  timeZone = 'Africa/Lagos',
): Promise<RevenueData> {
  const period = paymentReportPeriod(range, today, timeZone);
  const currStart = period.from;
  const currEnd = period.to;
  const prevStart = period.previousFrom;
  const prevEnd = period.previousTo;

  async function calculatePeriodMetrics(
    start: Date,
    end: Date,
  ): Promise<RevenuePeriod> {
    const [cashFlow] = await db
      .select({
        total: sql`coalesce(sum(case when ${payments.type} = 'refund'
          then -${payments.amountMinor} else ${payments.amountMinor} end), 0)`.mapWith(
          Number,
        ),
      })
      .from(payments)
      .where(
        and(
          eq(payments.status, 'paid'),
          gte(payments.paidAt, start),
          lte(payments.paidAt, end),
        ),
      );
    const paymentsReceivedMinor = cashFlow.total;

    const bookingsResult = await db
      .select({
        count: sql<number>`count(*)::int`,
        nights: sql<number>`coalesce(sum(${reservations.nights}), 0)::int`,
        subtotal: sql`coalesce(sum(${reservations.subtotalMinor}), 0)`.mapWith(
          Number,
        ),
      })
      .from(reservations)
      .where(
        and(
          sql`${reservations.status} NOT IN ('cancelled', 'expired')`,
          gte(reservations.createdAt, start),
          lte(reservations.createdAt, end),
        ),
      );

    const newBookings = bookingsResult[0]?.count ?? 0;
    const totalNights = bookingsResult[0]?.nights ?? 0;
    const totalSubtotal = bookingsResult[0]?.subtotal ?? 0;

    const avgNightlyRateMinor =
      totalNights > 0 ? Math.round(totalSubtotal / totalNights) : 0;

    const cancellationsResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reservations)
      .where(
        and(
          eq(reservations.status, 'cancelled'),
          gte(reservations.cancelledAt, start),
          lte(reservations.cancelledAt, end),
        ),
      );
    const cancellations = cancellationsResult[0]?.count ?? 0;

    return {
      paymentsReceivedMinor,
      newBookings,
      avgNightlyRateMinor,
      cancellations,
    };
  }

  const [current, previous] = await Promise.all([
    calculatePeriodMetrics(currStart, currEnd),
    calculatePeriodMetrics(prevStart, prevEnd),
  ]);

  const calcChange = (curr: number, prev: number): number => {
    if (prev === 0) return Math.sign(curr) * 100;
    return Math.round(((curr - prev) / Math.abs(prev)) * 100);
  };

  return {
    range,
    current,
    previous,
    changePercent: {
      payments: calcChange(
        current.paymentsReceivedMinor,
        previous.paymentsReceivedMinor,
      ),
      bookings: calcChange(current.newBookings, previous.newBookings),
      avgRate: calcChange(
        current.avgNightlyRateMinor,
        previous.avgNightlyRateMinor,
      ),
      cancellations: calcChange(current.cancellations, previous.cancellations),
    },
  };
}

/**
 * Recent Activity (last 10 events)
 */
export async function getDashboardActivity(
  limit = 10,
  now: Date = new Date(),
): Promise<ActivityEvent[]> {
  const [historyRows, enquiryRows, paymentRows] = await Promise.all([
    db
      .select({
        id: reservationStatusHistory.id,
        toStatus: reservationStatusHistory.toStatus,
        createdAt: reservationStatusHistory.createdAt,
        reference: reservations.reference,
        guestName: reservations.guestName,
      })
      .from(reservationStatusHistory)
      .innerJoin(
        reservations,
        eq(reservationStatusHistory.reservationId, reservations.id),
      )
      .orderBy(desc(reservationStatusHistory.createdAt))
      .limit(limit),

    db
      .select({
        id: enquiries.id,
        name: enquiries.name,
        subject: enquiries.subject,
        createdAt: enquiries.createdAt,
      })
      .from(enquiries)
      .orderBy(desc(enquiries.createdAt))
      .limit(limit),

    db
      .select({
        id: payments.id,
        amountMinor: payments.amountMinor,
        createdAt: payments.createdAt,
        reference: reservations.reference,
      })
      .from(payments)
      .innerJoin(reservations, eq(payments.reservationId, reservations.id))
      .where(
        and(eq(payments.status, 'paid'), sql`${payments.type} != 'refund'`),
      )
      .orderBy(desc(payments.createdAt))
      .limit(limit),
  ]);

  const events: ActivityEvent[] = [];

  for (const h of historyRows) {
    if (h.toStatus === 'confirmed') {
      events.push({
        id: `status-${h.id}`,
        type: 'new_booking',
        label: `Booking confirmed: ${h.reference} (${h.guestName})`,
        relativeTime: formatRelativeTime(h.createdAt, now),
        timestamp: h.createdAt.toISOString(),
        href: `/admin/reservations?ref=${h.reference}`,
      });
    } else if (h.toStatus === 'checked_in') {
      events.push({
        id: `status-${h.id}`,
        type: 'check_in',
        label: `Checked in: ${h.reference} (${h.guestName})`,
        relativeTime: formatRelativeTime(h.createdAt, now),
        timestamp: h.createdAt.toISOString(),
        href: `/admin/reservations?ref=${h.reference}`,
      });
    } else if (h.toStatus === 'checked_out') {
      events.push({
        id: `status-${h.id}`,
        type: 'check_out',
        label: `Checked out: ${h.reference} (${h.guestName})`,
        relativeTime: formatRelativeTime(h.createdAt, now),
        timestamp: h.createdAt.toISOString(),
        href: `/admin/reservations?ref=${h.reference}`,
      });
    } else if (h.toStatus === 'cancelled') {
      events.push({
        id: `status-${h.id}`,
        type: 'cancellation',
        label: `Booking cancelled: ${h.reference}`,
        relativeTime: formatRelativeTime(h.createdAt, now),
        timestamp: h.createdAt.toISOString(),
        href: `/admin/reservations?ref=${h.reference}`,
      });
    }
  }

  for (const e of enquiryRows) {
    events.push({
      id: `enquiry-${e.id}`,
      type: 'new_enquiry',
      label: `New enquiry from ${e.name}: "${e.subject || 'Room question'}"`,
      relativeTime: formatRelativeTime(e.createdAt, now),
      timestamp: e.createdAt.toISOString(),
      href: `/admin/enquiries?id=${e.id}`,
    });
  }

  for (const p of paymentRows) {
    events.push({
      id: `payment-${p.id}`,
      type: 'payment_received',
      label: `Payment received for ${p.reference} (${formatMinor(p.amountMinor)})`,
      relativeTime: formatRelativeTime(p.createdAt, now),
      timestamp: p.createdAt.toISOString(),
      href: `/admin/payments?ref=${p.reference}`,
    });
  }

  return events
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )
    .slice(0, limit);
}

/**
 * Check-in Quick Action
 * Validates transition from confirmed -> checked_in
 */
export async function checkInReservation(
  reservationId: string,
  staffUserId: string,
): Promise<DashboardReservationRow> {
  const now = new Date();

  await db.transaction(async (tx) => {
    const [res] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, reservationId))
      .limit(1)
      .for('update');

    if (!res) {
      throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    }

    const settings = await getHotelRow();
    if (
      res.checkIn >
      zonedClock(new Date(), settings?.timezone ?? 'Africa/Lagos').today
    )
      throw new Error(
        ERROR_MESSAGES.CHECK_IN_IS_ONLY_ALLOWED_ON_OR_AFTER_ARRIVAL,
      );
    const today = zonedClock(now, settings?.timezone ?? 'Africa/Lagos').today;
    if (today >= res.checkOut)
      throw new Error(
        'The booked nights have ended. Update the stay before check-in.',
      );
    const [unit] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.id, res.roomId))
      .for('update');
    if (!unit?.isActive || unit.status !== 'active')
      throw new Error('Assign an active room before check-in.');
    if (res.status !== 'confirmed') {
      throw new Error(ERROR_MESSAGES.CANNOT_CHECK_IN_STATUS(res.status));
    }

    await tx
      .update(reservations)
      .set({
        status: 'checked_in',
        checkedInAt: now,
        updatedAt: now,
      })
      .where(eq(reservations.id, reservationId));

    await tx.insert(reservationStatusHistory).values({
      reservationId,
      fromStatus: 'confirmed',
      toStatus: 'checked_in',
      reason: 'Staff check-in via dashboard quick action',
      changedBy: staffUserId,
    });

    await tx.insert(auditLogs).values({
      actorId: staffUserId,
      entity: 'reservation',
      entityId: reservationId,
      action: 'check_in',
      reason: 'Dashboard check-in',
      changes: {
        status: { from: 'confirmed', to: 'checked_in' },
        checkedInAt: now.toISOString(),
      },
    });
  });

  const [updated] = await db
    .select({
      id: reservations.id,
      reference: reservations.reference,
      guestName: reservations.guestName,
      roomTypeName: roomTypes.name,
      roomNumber: rooms.roomNumber,
      nights: reservations.nights,
      adults: reservations.adults,
      children: reservations.children,
      balanceMinor: reservations.balanceMinor,
      status: reservations.status,
      arrivalTime: reservations.arrivalTime,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
    })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);

  return updated;
}

/**
 * Check-out Quick Action
 * Validates transition from checked_in -> checked_out
 */
export async function checkOutReservation(
  reservationId: string,
  staffUserId: string,
  input: DepartureInput = {},
): Promise<DashboardReservationRow> {
  const [res] = await db
    .select()
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);

  if (!res) {
    throw new Error(ERROR_MESSAGES.RESERVATION_NOT_FOUND);
  }

  if (res.status !== 'checked_in') {
    throw new Error(ERROR_MESSAGES.CANNOT_CHECK_OUT_STATUS(res.status));
  }

  const now = new Date();

  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, reservationId))
      .for('update');
    if (current?.status !== 'checked_in')
      throw new Error(ERROR_MESSAGES.RESERVATION_IS_NOT_CHECKED_IN);
    const { credit, adjustment, version } = departureSchema.parse(input);
    if (version && current.updatedAt.toISOString() !== version)
      throw new Error('Refresh this reservation before checkout.');
    const [actor] = await tx
      .select({ role: staffUsers.role })
      .from(staffUsers)
      .where(eq(staffUsers.id, staffUserId));
    if (
      (credit || adjustment) &&
      (!version || !actor || !['owner', 'manager'].includes(actor.role))
    )
      throw new Error(
        'A manager or owner must review this reservation and approve exceptions.',
      );
    const today = zonedClock(
      now,
      (await getHotelRow())?.timezone ?? 'Africa/Lagos',
    ).today;
    let reduction = 0;
    if (adjustment) {
      const nights = await tx
        .select()
        .from(reservationNights)
        .where(eq(reservationNights.reservationId, reservationId));
      const unused = new Map(
        nights
          .filter((n) => n.date >= today && n.date < current.checkOut)
          .map((n) => [n.date, n.rateMinor]),
      );
      for (const line of adjustment.lines) {
        if (line.amountMinor > (unused.get(line.date) ?? 0))
          throw new Error(
            'Only unused nights can be adjusted, once each up to the night rate.',
          );
        unused.delete(line.date);
        reduction += line.amountMinor;
      }
    }
    const totalMinor = current.totalMinor - reduction;
    if (totalMinor < 0)
      throw new Error('Adjustment exceeds the agreed stay total.');
    const ledger = await recomputeReservationFinancials(
      tx,
      reservationId,
      totalMinor,
    );
    if (!ledger || ledger.pendingRefundMinor)
      throw new Error('Resolve pending refunds before checkout.');
    const { balanceMinor } = ledger;
    if (balanceMinor && !credit)
      throw new Error(
        'Collect the balance or have a manager approve credit in reservation details.',
      );
    if (credit && (!balanceMinor || credit.dueDate < today))
      throw new Error(
        'Credit requires an outstanding balance and a due date of today or later.',
      );
    const refundMinor = Math.max(
      0,
      ledger.paidMinor - ledger.refundedMinor - totalMinor,
    );
    if (refundMinor > 0)
      await requestReservationRefund(
        tx,
        reservationId,
        refundMinor,
        'Early departure adjustment',
      );
    const departure = {
      credit,
      adjustment,
      approvedBy: staffUserId,
      date: today,
      originalMinor: current.totalMinor,
      balanceMinor,
      refundMinor,
    };
    const snapshot =
      current.snapshot as unknown as import('@/types/booking.types').ReservationSnapshot;
    const discountMinor = current.discountMinor + reduction;
    await tx
      .update(reservations)
      .set({
        status: 'checked_out',
        totalMinor,
        balanceMinor,
        discountMinor,
        snapshot: {
          ...snapshot,
          departure,
          ...(reduction
            ? {
                breakdown: {
                  ...snapshot.breakdown,
                  totalMinor,
                  discount: {
                    label: 'Discounts including early departure',
                    amountMinor: discountMinor,
                  },
                },
              }
            : {}),
        },
        checkedOutAt: now,
        updatedAt: now,
      })
      .where(eq(reservations.id, reservationId));

    await tx.insert(reservationStatusHistory).values({
      reservationId,
      fromStatus: 'checked_in',
      toStatus: 'checked_out',
      reason: 'Staff checkout',
      changedBy: staffUserId,
    });

    await queueDepartureThankYou(tx, current);

    await tx.insert(auditLogs).values({
      actorId: staffUserId,
      entity: 'reservation',
      entityId: reservationId,
      action: 'check_out',
      reason: adjustment?.reason ?? credit?.reason ?? 'Dashboard check-out',
      actorRole: actor?.role,
      changes: {
        departure,
        status: { from: 'checked_in', to: 'checked_out' },
        checkedOutAt: now.toISOString(),
      },
    });
  });

  const [updated] = await db
    .select({
      id: reservations.id,
      reference: reservations.reference,
      guestName: reservations.guestName,
      roomTypeName: roomTypes.name,
      roomNumber: rooms.roomNumber,
      nights: reservations.nights,
      adults: reservations.adults,
      children: reservations.children,
      balanceMinor: reservations.balanceMinor,
      status: reservations.status,
      arrivalTime: reservations.arrivalTime,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
    })
    .from(reservations)
    .innerJoin(rooms, eq(reservations.roomId, rooms.id))
    .innerJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);

  return updated;
}
