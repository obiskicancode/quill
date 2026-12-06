import { and, eq } from 'drizzle-orm';

import { config } from '@/config';
import { db } from '@/db';
import { notificationTemplates, type notificationLogs } from '@/db/schema';
import { loadStoredReservation } from '@/lib/booking/store';
import { formatMinor } from '@/lib/format';

import { resolvePlaceholders, TEMPLATE_REGISTRY } from './registry';

/** Receiver contract: fully rendered text and a stable delivery id for deduplication. */
export async function renderNotification(
  log: typeof notificationLogs.$inferSelect,
) {
  if (log.body) return { subject: log.subject, body: log.body };
  if (!log.reservationId)
    throw new Error('Notification has no body or booking context');
  const { reservations } = await import('@/db/schema');
  const [row] = await db
    .select({ reference: reservations.reference })
    .from(reservations)
    .where(eq(reservations.id, log.reservationId));
  const r = row && (await loadStoredReservation(row.reference));
  if (!r) throw new Error('Notification booking is unavailable');
  const aliases: Record<string, string> = {
    paid: 'payment_receipt',
    dates_changed: 'booking_changed',
    details_changed: 'booking_changed',
    booking_cancelled: 'cancellation_notice',
  };
  const key =
    aliases[log.templateKey ?? ''] ?? log.templateKey ?? 'booking_confirmation';
  const template = TEMPLATE_REGISTRY[key];
  const [saved] = await db
    .select()
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.key, key),
        eq(notificationTemplates.channel, 'email'),
      ),
    )
    .limit(1);
  const vars: Record<string, string> = {
    guest_name: r.guest.fullName,
    changes_summary:
      'Your booking details were updated. Review your current itinerary using the link below.',
    new_check_in: r.stay.checkIn,
    new_check_out: r.stay.checkOut,
    reason: r.history.at(-1)?.detail ?? 'Contact reception for details.',
    cancellation_date: r.cancellation
      ? new Date(r.cancellation.at).toISOString()
      : '',
    refund_amount: formatMinor((r.pendingRefundMinor ?? 0) + r.refundedMinor),
    refund_timeline:
      (r.pendingRefundMinor ?? 0) > 0
        ? 'Pending provider or reception processing. Contact the hotel for progress.'
        : 'No outstanding refund obligation.',
    booking_status: r.status,
    reference: r.reference,
    room_name: r.snapshot.room.name,
    check_in: r.stay.checkIn,
    check_out: r.stay.checkOut,
    nights: String(r.snapshot.breakdown.nights),
    guests: String(r.stay.adults + r.stay.children),
    total_amount: formatMinor(r.totals.totalMinor),
    paid_amount: formatMinor(r.paidMinor),
    balance_amount: formatMinor(
      Math.max(0, r.totals.totalMinor - r.paidMinor + r.refundedMinor),
    ),
    amount: formatMinor(r.paidMinor),
    payment_reference: r.paymentReference ?? '',
    payment_method: r.method ?? 'Pay at hotel',
    payment_date: r.paidAt ? new Date(r.paidAt).toISOString() : '',
    hotel_name: r.snapshot.hotel.name,
    hotel_address: r.snapshot.hotel.addressLines.join(', '),
    hotel_phone: r.snapshot.hotel.phoneDisplay,
    manage_url: `${config.SITE.URL}/booking/manage?ref=${encodeURIComponent(r.reference)}`,
  };
  const fallback = `Booking ${r.reference}: ${key}. Status: ${r.status}. Stay: ${r.stay.checkIn} to ${r.stay.checkOut}. Total: ${vars.total_amount}. Paid: ${vars.paid_amount}. Manage: ${vars.manage_url}`;
  // A queued confirmation may be delivered after approval, expiry or cancellation.
  // Report current truth instead of sending an obsolete confirmation claim.
  if (
    ['booking_confirmation', 'booking_approved'].includes(key) &&
    ![
      'confirmed',
      'reserved_pay_at_hotel',
      'checked_in',
      'checked_out',
    ].includes(r.status)
  )
    return {
      subject: `Booking ${r.reference}: ${r.status.replaceAll('_', ' ')}`,
      body: fallback,
    };
  return {
    subject: resolvePlaceholders(
      saved?.subject ??
        template?.defaultSubject ??
        log.subject ??
        `Booking ${r.reference}`,
      vars,
    ),
    body: resolvePlaceholders(
      saved?.body ?? template?.defaultBody ?? fallback,
      vars,
    ),
  };
}
