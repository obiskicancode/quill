import { eq } from 'drizzle-orm';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { reservations } from '@/db/schema';
import type { NotificationLog } from '@/db/types';
import { loadStoredReservation } from '@/lib/booking/store';
import { getBankAccountRows, getHotelRow } from '@/lib/db/queries/content-data';
import { formatMinorExact } from '@/lib/format';
import { balanceFromLedger } from '@/lib/reservations/ledger';

import type { NotificationInput } from './client';
import {
  NotificationConfigurationError,
  requireNotificationDefinition,
} from './registry';

export async function buildNotificationInput(
  log: NotificationLog,
): Promise<Omit<NotificationInput, 'from'>> {
  let key = requireNotificationDefinition(log.templateKey).key;
  let variables = log.variables;
  if (!variables) {
    if (!log.reservationId)
      throw new NotificationConfigurationError(
        ERROR_MESSAGES.NOTIFICATION_VARIABLES_ARE_MISSING,
      );
    const [row] = await db
      .select({
        reference: reservations.reference,
        cancelledAt: reservations.cancelledAt,
      })
      .from(reservations)
      .where(eq(reservations.id, log.reservationId));
    const r = row && (await loadStoredReservation(row.reference));
    if (!r)
      throw new NotificationConfigurationError(
        ERROR_MESSAGES.NOTIFICATION_BOOKING_IS_UNAVAILABLE,
      );
    const manageUrl = `${config.SITE.URL.replace(/\/$/, '')}/booking/manage?ref=${encodeURIComponent(r.reference)}`;
    const [bank] =
      key === 'bank_transfer_instructions' ? await getBankAccountRows() : [];
    if (key === 'bank_transfer_instructions' && !bank)
      throw new NotificationConfigurationError(
        ERROR_MESSAGES.BANK_ACCOUNT_IS_NOT_CONFIGURED,
      );
    const hotel = ['arrival_reminder', 'thank_you'].includes(key)
      ? await getHotelRow()
      : null;
    const netPaid = Math.max(0, r.paidMinor - r.refundedMinor);
    const balance =
      r.status === 'cancelled' || r.status === 'expired'
        ? 0
        : balanceFromLedger(r.totals.totalMinor, r.paidMinor, r.refundedMinor);
    variables = {
      guest_name: r.guest.fullName,
      amount_due: formatMinorExact(balance),
      payment_url: manageUrl,
      due_date: new Date(r.holdExpiresAt).toISOString(),
      hold_expires_at: new Date(r.holdExpiresAt).toISOString(),
      bank_name: bank?.bankName ?? '',
      account_name: bank?.accountName ?? '',
      account_number: bank?.accountNumber ?? '',
      upload_proof_url: manageUrl,
      reupload_url: manageUrl,
      check_in_date: r.stay.checkIn,
      check_in_time: r.snapshot.times.checkIn,
      directions_url:
        hotel?.googleMapsUrl ??
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.snapshot.hotel.mapQuery ?? r.snapshot.hotel.addressLines.join(', '))}`,
      review_url: hotel?.googleReviewsUrl ?? '',
      admin_url: `${config.SITE.URL.replace(/\/$/, '')}/admin/reservations/${r.id}`,
      payment_status:
        netPaid >= r.totals.totalMinor
          ? 'paid'
          : netPaid > 0
            ? 'partially_paid'
            : 'unpaid',
      refund_method: r.refunds.at(-1)?.method ?? '',
      refund_reference: r.refunds.at(-1)?.id ?? '',
      note: '',

      changes_summary:
        'Your booking details were updated. Review your current itinerary using the link below.',
      new_check_in: r.stay.checkIn,
      new_check_out: r.stay.checkOut,
      reason: r.history.at(-1)?.detail ?? 'Contact reception for details.',
      cancellation_date: r.cancellation
        ? new Date(r.cancellation.at).toISOString()
        : (row.cancelledAt?.toISOString() ?? ''),
      refund_amount:
        key !== 'cancellation_notice'
          ? formatMinorExact((r.pendingRefundMinor ?? 0) + r.refundedMinor)
          : r.cancellation
            ? formatMinorExact(r.cancellation.refund.refundMinor)
            : 'Contact the hotel for the refund amount.',
      refund_timeline:
        r.cancellation?.refund.timeline ??
        'Contact the hotel for refund details.',
      booking_status: r.status,
      reference: r.reference,
      room_name: r.snapshot.room.name,
      check_in: r.stay.checkIn,
      check_out: r.stay.checkOut,
      nights: String(r.snapshot.breakdown.nights),
      guests: String(r.stay.adults + r.stay.children),
      total_amount: formatMinorExact(r.totals.totalMinor),
      paid_amount: formatMinorExact(netPaid),
      balance_amount: formatMinorExact(balance),
      amount: formatMinorExact(r.paidMinor),
      payment_reference: r.paymentReference ?? '',
      payment_method: r.deskTender ?? r.method ?? 'Pay at hotel',
      payment_date: r.paidAt ? new Date(r.paidAt).toISOString() : '',
      hotel_name: r.snapshot.hotel.name,
      hotel_address: r.snapshot.hotel.addressLines.join(', '),
      hotel_phone: r.snapshot.hotel.phoneDisplay,
      manage_url: manageUrl,
    };

    // A delayed confirmation must report current booking truth.
    if (
      ['booking_confirmation', 'booking_approved'].includes(key) &&
      ![
        'confirmed',
        'reserved_pay_at_hotel',
        'checked_in',
        'checked_out',
      ].includes(r.status)
    )
      key = 'booking_status_update';
  }
  const definition = requireNotificationDefinition(key);
  return {
    request_id: log.id,
    notification_type: 'email',
    recipient: { email: log.recipient },
    template_code: definition.templateCode,
    variables: Object.fromEntries(
      definition.allowedPlaceholders.map((name) => {
        if (typeof variables?.[name] !== 'string')
          throw new NotificationConfigurationError(
            ERROR_MESSAGES.MISSING_NOTIFICATION_VARIABLE(name),
          );
        return [name, variables[name]];
      }),
    ),
  };
}
