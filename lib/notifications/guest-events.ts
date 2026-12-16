import {
  and,
  eq,
  inArray,
  isNotNull,
  notExists,
  notLike,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';

import { config } from '@/config';
import { db } from '@/db';
import { notificationLogs, payments, reservations } from '@/db/schema';
import type { NotificationLog } from '@/db/types';
import type { StoredReservation } from '@/lib/booking/model';
import { loadStoredReservation } from '@/lib/booking/store';
import { addDays, hotelClock } from '@/lib/dates';
import { getBankAccountRows, getHotelRow } from '@/lib/db/queries/content-data';
import { formatMinorExact } from '@/lib/format';
import { installmentDue } from '@/lib/reservations/ledger';
import type { BankDetails } from '@/types/checkout.types';

type Executor = Pick<typeof db, 'insert'>;
const email = z.email().max(255);
const arrivalStatuses = ['confirmed'] as const;

function guestEmail(destination: string | null, reference?: string) {
  if (reference?.startsWith('DEMO-')) return null;
  const parsed = email.safeParse(destination?.trim());
  return parsed.success ? parsed.data : null;
}

async function enqueue(
  tx: Executor,
  input: {
    reservationId?: string;
    reference?: string;
    recipient: string | null;
    templateKey:
      | 'enquiry_auto_reply'
      | 'payment_link'
      | 'bank_transfer_instructions'
      | 'thank_you';
    variables?: Record<string, string>;
    dedupeKey: string;
  },
) {
  const { reference, recipient, ...log } = input;
  const destination = guestEmail(recipient, reference);
  if (destination)
    await tx
      .insert(notificationLogs)
      .values({ ...log, recipient: destination, channel: 'email' });
}

export async function queueEnquiryAcknowledgement(
  tx: Executor,
  enquiry: { id: string; name: string; email: string; responseHours: number },
) {
  const hotel = await getHotelRow();
  if (!hotel) return;
  await enqueue(tx, {
    recipient: enquiry.email,
    templateKey: 'enquiry_auto_reply',
    dedupeKey: `enquiry-ack:${enquiry.id}`,
    variables: {
      sender_name: enquiry.name,
      hotel_name: hotel.displayName,
      hotel_phone: hotel.publicPhones[0] ?? '',
      response_hours: String(enquiry.responseHours),
    },
  });
}

export async function queueDepartureThankYou(
  tx: Executor,
  booking: {
    id: string;
    reference: string;
    guestEmail: string | null;
    guestEmailMissing: boolean;
  },
) {
  if (booking.guestEmailMissing) return;
  await enqueue(tx, {
    recipient: booking.guestEmail,
    reservationId: booking.id,
    reference: booking.reference,
    templateKey: 'thank_you',
    dedupeKey: `departure:${booking.id}`,
  });
}

export async function queueGuestPaymentNotice(
  tx: Executor,
  booking: StoredReservation,
  input:
    | {
        kind: 'online';
        amountMinor: number;
        dueAt: number;
        url: string;
        paymentReference: string;
      }
    | {
        kind: 'bank_transfer';
        amountMinor: number;
        dueAt: number;
        bank: BankDetails;
        changeId?: string;
      },
) {
  if (
    input.amountMinor <= 0 ||
    !Number.isFinite(input.dueAt) ||
    input.dueAt <= Date.now()
  )
    return;
  const base = config.SITE.URL.replace(/\/$/, '');
  const common = {
    recipient: booking.guest.email,
    reservationId: booking.id,
    reference: booking.reference,
  };
  const variables = {
    guest_name: booking.guest.fullName,
    reference: booking.reference,
    amount_due: formatMinorExact(input.amountMinor),
    hotel_name: booking.snapshot.hotel.name,
  };
  if (input.kind === 'online') {
    // Email only the actual hosted checkout session returned by the configured provider.
    if (URL.parse(input.url)?.protocol !== 'https:') return;
    await enqueue(tx, {
      ...common,
      templateKey: 'payment_link',
      dedupeKey: `online-notice:${input.paymentReference}`,
      variables: {
        ...variables,
        payment_url: input.url,
        due_date: new Date(input.dueAt).toISOString(),
        hotel_phone: booking.snapshot.hotel.phoneDisplay,
      },
    });
  } else if (input.bank.bankName && input.bank.accountNumber) {
    await enqueue(tx, {
      ...common,
      templateKey: 'bank_transfer_instructions',
      dedupeKey: `bank-notice:${input.changeId ?? booking.id}`,
      variables: {
        ...variables,
        bank_name: input.bank.bankName,
        account_name: input.bank.accountName,
        account_number: input.bank.accountNumber,
        upload_proof_url: `${base}/booking/manage?ref=${encodeURIComponent(booking.reference)}`,
        hold_expires_at: new Date(input.dueAt).toISOString(),
      },
    });
  }
}

/** Run from existing maintenance. The locked batches dedupe across concurrent workers. */
export async function queueArrivalReminders(now: Date = new Date()) {
  const hotel = await getHotelRow();
  if (!hotel) return 0;
  const arrival = addDays(hotelClock(now, hotel.timezone).today, 1);
  const dedupeKey = sql<string>`'arrival:' || ${reservations.id}::text || ':' || ${reservations.checkIn}::text`;
  return db.transaction(async (tx) => {
    const candidates = await tx
      .select({
        id: reservations.id,
        recipient: reservations.guestEmail,
        reference: reservations.reference,
        dedupeKey,
      })
      .from(reservations)
      .where(
        and(
          eq(reservations.checkIn, arrival),
          inArray(reservations.status, [...arrivalStatuses]),
          eq(reservations.guestEmailMissing, false),
          isNotNull(reservations.guestEmail),
          notLike(reservations.reference, 'DEMO-%'),
          notExists(
            tx
              .select({ id: notificationLogs.id })
              .from(notificationLogs)
              .where(
                and(
                  eq(notificationLogs.reservationId, reservations.id),
                  eq(notificationLogs.dedupeKey, dedupeKey),
                ),
              ),
          ),
        ),
      )
      .orderBy(reservations.id)
      .limit(100)
      .for('update', { skipLocked: true });

    // Recheck after locking: a competing transaction might have finished while this query waited.
    let queued = 0;
    for (const booking of candidates) {
      const recipient = guestEmail(booking.recipient, booking.reference);
      if (!recipient) continue;
      const [existing] = await tx
        .select({ id: notificationLogs.id })
        .from(notificationLogs)
        .where(
          and(
            eq(notificationLogs.reservationId, booking.id),
            eq(notificationLogs.dedupeKey, booking.dedupeKey),
          ),
        )
        .limit(1);
      if (existing) continue;
      await tx.insert(notificationLogs).values({
        reservationId: booking.id,
        recipient,
        templateKey: 'arrival_reminder',
        channel: 'email',
        dedupeKey: booking.dedupeKey,
      });
      queued++;
    }
    return queued;
  });
}

/** Avoid sending a stale reminder or payment instruction before the first delivery attempt. */
export async function isGuestEventObsolete(
  log: NotificationLog,
  now: Date = new Date(),
) {
  if (!log.reservationId) return false;
  // Older retries without event identity cannot prove that an actionable instruction is current.
  if (!log.dedupeKey)
    return [
      'payment_link',
      'bank_transfer_instructions',
      'arrival_reminder',
    ].includes(log.templateKey ?? '');
  const variables = log.submissionPayload?.variables ?? log.variables;
  if (
    log.templateKey === 'arrival_reminder' &&
    log.dedupeKey.startsWith('arrival:')
  ) {
    const [row] = await db
      .select({
        status: reservations.status,
        checkIn: reservations.checkIn,
        email: reservations.guestEmail,
      })
      .from(reservations)
      .where(eq(reservations.id, log.reservationId));
    const hotel = await getHotelRow();
    if (!hotel) return false;
    return (
      !row ||
      row.status !== 'confirmed' ||
      row.email?.trim().toLowerCase() !== log.recipient.toLowerCase() ||
      log.dedupeKey !== `arrival:${log.reservationId}:${row.checkIn}` ||
      row.checkIn !== addDays(hotelClock(now, hotel.timezone).today, 1)
    );
  }
  if (
    log.templateKey === 'payment_link' &&
    log.dedupeKey.startsWith('online-notice:')
  ) {
    const paymentRef = log.dedupeKey.slice('online-notice:'.length);
    const [row] = await db
      .select({
        status: payments.status,
        amountMinor: payments.amountMinor,
        reservationStatus: reservations.status,
        paidMinor: reservations.amountPaidMinor,
        refundedMinor: reservations.amountRefundedMinor,
        totalMinor: reservations.totalMinor,
        dueNowMinor: reservations.depositRequiredMinor,
        note: payments.note,
        email: reservations.guestEmail,
      })
      .from(payments)
      .innerJoin(reservations, eq(reservations.id, payments.reservationId))
      .where(
        and(
          eq(payments.reservationId, log.reservationId),
          eq(payments.reference, paymentRef),
        ),
      );
    return (
      row?.status !== 'pending' ||
      row.email?.trim().toLowerCase() !== log.recipient.toLowerCase() ||
      ['cancelled', 'expired', 'checked_in', 'checked_out', 'no_show'].includes(
        row.reservationStatus,
      ) ||
      (!row.note &&
        installmentDue({ ...row, totals: row }) !== row.amountMinor) ||
      variables?.amount_due !== formatMinorExact(row.amountMinor) ||
      !(Date.parse(variables?.due_date ?? '') > now.getTime())
    );
  }
  if (
    log.templateKey === 'bank_transfer_instructions' &&
    log.dedupeKey.startsWith('bank-notice:')
  ) {
    const [row] = await db
      .select({ reference: reservations.reference })
      .from(reservations)
      .where(eq(reservations.id, log.reservationId));
    const booking = row && (await loadStoredReservation(row.reference));
    const paymentScope = log.dedupeKey.slice('bank-notice:'.length);
    const stillAwaitingTransfer =
      booking &&
      (paymentScope === log.reservationId
        ? booking.status === 'awaiting_transfer'
        : booking.pendingChange?.changeId === paymentScope &&
          booking.pendingChange.status === 'awaiting_transfer');
    if (
      !booking ||
      !stillAwaitingTransfer ||
      booking.guest.email?.trim().toLowerCase() !==
        log.recipient.toLowerCase() ||
      ['cancelled', 'expired'].includes(booking.status) ||
      variables?.amount_due !==
        formatMinorExact(
          paymentScope === log.reservationId
            ? installmentDue(booking)
            : (booking.pendingChange?.amountDueMinor ?? 0),
        ) ||
      !(Date.parse(variables?.hold_expires_at ?? '') > now.getTime())
    )
      return true;
    const [bank] = await getBankAccountRows();
    return (
      !bank ||
      bank.accountNumber !== variables?.account_number ||
      bank.bankName !== variables?.bank_name ||
      bank.accountName !== variables?.account_name
    );
  }
  return false;
}
