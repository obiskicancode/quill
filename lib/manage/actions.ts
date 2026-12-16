/**
 * Guest-initiated manage mutations: cancel, edit details, quote and commit a
 * date change. Every path re-checks the server-side rules and the saved policy
 * before writing, and all money is computed on the server.
 */
import { isDeepStrictEqual } from 'node:util';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { SUCCESS_MESSAGES } from '@/constants/success-messages';
import { db } from '@/db';
import { nightsBetween } from '@/lib/dates';
import { findAvailableRoom } from '@/lib/db/repositories/rooms.repo';
import type { Executor } from '@/lib/db/transaction';
import { detailsPatchSchema } from '@/schemas/checkout.schema';
import type { CancelRequest, DetailsRequest } from '@/schemas/manage.schema';
import type { CheckoutBreakdown } from '@/types/checkout.types';
import type { Clock, ISODate } from '@/types/dates.types';
import type {
  CancellationPreview,
  ChangeQuoteResponse,
  PendingChange,
  PriceDifference,
  RefundStatus,
} from '@/types/manage.types';
import type { StayInput, Violation } from '@/types/stay.types';

import {
  applyStayChange,
  deleteStoredQuote,
  getStoredQuote,
  logEvent,
  newId,
  notify,
  saveQuote,
  saveStayChange,
  saveStoredReservation,
  type StoredReservation,
} from '../booking/store';
import { buildCheckoutQuote } from '../checkout/quote';
import { isPaymentProviderId } from '../payments';
import { requestReservationRefund } from '../reservations/refund-allocation';
import { formatRange } from '../rooms';
import { getPricingSettings, getRoomDetail } from '../rooms/detail';
import { validateStay } from '../rooms/pricing';
import { allowedActions, freeDeadline, previewCancellation } from './rules';
import { getManageSettings } from './settings';

export type CancelOutcome =
  | { status: 'cancelled' }
  | { status: 'not_allowed'; reason: string }
  | { status: 'preview_changed'; preview: CancellationPreview };

/**
 * Cancels a booking when the guest's expected refund still matches the current
 * preview. Records the cancellation, refund ledger entry and notification.
 */
export async function cancelBooking(
  r: StoredReservation,
  req: CancelRequest,
  clock: Clock,
  executor: Executor = db,
): Promise<CancelOutcome> {
  const settings = await getManageSettings();
  const allowed = allowedActions(r, clock, settings).canCancel;
  if (!allowed.allowed)
    return {
      status: 'not_allowed',
      reason: allowed.reason ?? ERROR_MESSAGES.CANNOT_CANCEL_ONLINE,
    };

  const preview = previewCancellation(r, clock, settings);
  if (preview.refundMinor !== req.expectedRefundMinor)
    return { status: 'preview_changed', preview };

  const manual = preview.refundMethod === 'manual_bank';
  const onlineProvider =
    r.paymentProvider && isPaymentProviderId(r.paymentProvider)
      ? r.paymentProvider
      : null;
  const refundStatus: RefundStatus =
    preview.refundMinor <= 0
      ? 'none'
      : !manual && onlineProvider && r.paymentReference
        ? 'initiated'
        : 'pending_manual';

  r.status = 'cancelled';
  r.pendingChange = null;
  r.cancellation = {
    at: Date.now(),
    reason: req.reason ?? null,
    note: req.note ?? null,
    refund: preview,
    refundStatus,
  };
  logEvent(r, 'cancelled', undefined, 'guest');

  if (preview.refundMinor > 0) {
    r.refunds.push(
      ...(await requestReservationRefund(
        executor,
        r.id,
        preview.refundMinor,
        `Cancellation refund: ${req.reason ?? 'Guest cancellation'}`,
      )),
    );
    logEvent(
      r,
      refundStatus === 'pending_manual'
        ? 'refund_pending_manual'
        : 'refund_initiated',
      undefined,
      'system',
    );
  }
  notify(
    r,
    'cancellation_notice',
    SUCCESS_MESSAGES.CANCELLATION_CONFIRMED_EMAIL,
  );
  await saveStoredReservation(r, executor);
  return { status: 'cancelled' };
}

export type DetailsOutcome =
  { status: 'saved' } | { status: 'not_allowed'; reason: string };

/**
 * Validates and saves the editable guest details, then queues the change
 * notification. Email is intentionally not editable here.
 */
export async function saveDetails(
  r: StoredReservation,
  patch: DetailsRequest['details'],
  clock: Clock,
  executor: Executor = db,
): Promise<DetailsOutcome> {
  const allowed = allowedActions(
    r,
    clock,
    await getManageSettings(),
  ).canEditDetails;
  if (!allowed.allowed)
    return {
      status: 'not_allowed',
      reason: allowed.reason ?? ERROR_MESSAGES.DETAILS_CANNOT_EDIT,
    };
  const parsed = detailsPatchSchema.parse(patch);
  r.guest = { ...r.guest, ...parsed };
  logEvent(
    r,
    'details_changed',
    'Name, phone, country, arrival time or requests',
    'guest',
  );
  notify(r, 'booking_changed', SUCCESS_MESSAGES.DETAILS_CHANGES_EMAILED);
  await saveStoredReservation(r, executor);
  return { status: 'saved' };
}

const sameDates = (r: StoredReservation, a: ISODate, b: ISODate) =>
  r.stay.checkIn === a && r.stay.checkOut === b;

/**
 * Quotes new dates for the same room: validates the stay, re-prices it and
 * stores a short-lived quote with the price difference and new policy.
 */
export async function quoteChange(
  r: StoredReservation,
  req: { checkIn: ISODate; checkOut: ISODate },
  clock: Clock,
  executor: Executor = db,
): Promise<ChangeQuoteResponse> {
  const settings = await getManageSettings();
  const allowed = allowedActions(r, clock, settings).canChangeDates;
  if (!allowed.allowed)
    return {
      status: 'not_allowed',
      reason: allowed.reason ?? ERROR_MESSAGES.DATES_CANNOT_CHANGE_ONLINE,
    };

  const room = await getRoomDetail(r.roomSlug);
  const hotelSettings = await getPricingSettings();
  if (!room)
    return {
      status: 'not_allowed',
      reason: ERROR_MESSAGES.ROOM_CANNOT_CHANGE_ONLINE,
    };

  const violations: Violation[] = [];
  if (sameDates(r, req.checkIn, req.checkOut))
    violations.push({
      code: ERROR_CODES.MIN_NIGHTS,
      message: ERROR_MESSAGES.CURRENT_DATES,
    });
  else {
    const stay: StayInput & { checkIn: ISODate; checkOut: ISODate } = {
      ...req,
      adults: r.stay.adults,
      children: r.stay.children,
      extraBed: r.stay.extraBed,
    };
    violations.push(...validateStay(room, hotelSettings, stay, clock));
  }
  if (violations.length > 0) return { status: 'rule', violations };

  const q = await buildCheckoutQuote({
    room: r.roomSlug,
    ...req,
    adults: r.stay.adults,
    children: r.stay.children,
    extraBed: r.stay.extraBed,
    extras: r.extras,
    excludeReservationId: r.id,
  });
  const roomReassigned = false;
  if (q.status === 'unavailable')
    return { status: 'unavailable', suggestions: q.suggestions };
  if (q.status === 'invalid')
    return {
      status: 'rule',
      violations: [{ code: ERROR_CODES.MIN_NIGHTS, message: q.message }],
    };

  const oldTotal = r.totals.totalMinor;
  const newTotal = q.breakdown.totalMinor;
  const diff = newTotal - oldTotal;
  const settle: 'now' | 'at_hotel' =
    r.mode === 'full' && r.paidMinor > 0 ? 'now' : 'at_hotel';
  const manual = r.method === 'bank_transfer';
  const difference: PriceDifference =
    diff > 0
      ? { kind: 'pay', amountMinor: diff, settle }
      : diff < 0
        ? {
            kind: 'refund',
            amountMinor: -diff,
            settle,
            refundMethod:
              settle === 'now'
                ? manual
                  ? 'manual_bank'
                  : 'original_payment'
                : 'none',
            timeline:
              settle === 'now'
                ? manual
                  ? settings.manualRefundTimeline
                  : settings.refundTimeline
                : null,
          }
        : { kind: 'none', amountMinor: 0, settle };

  const policy = freeDeadline(
    r.snapshot.policy,
    req.checkIn,
    r.snapshot.times.checkIn24,
    clock,
    r.snapshot.times.timeZone,
  );
  const stored = {
    id: newId(),
    reference: r.reference,
    ...req,
    breakdown: q.breakdown,
    oldTotalMinor: oldTotal,
    newTotalMinor: newTotal,
    settle,
    roomReassigned,
    policy: { ...policy, reservationVersion: r.version ?? null },
    expiresAt: Date.now() + settings.quoteTtlMinutes * 60_000,
  };
  await saveQuote(stored, executor);

  return {
    status: 'ok',
    quoteId: stored.id,
    expiresAt: new Date(stored.expiresAt).toISOString(),
    ...req,
    nights: nightsBetween(req.checkIn, req.checkOut),
    breakdown: q.breakdown,
    oldTotalMinor: oldTotal,
    newTotalMinor: newTotal,
    difference,
    roomReassigned,
    newPolicy: {
      nonRefundable: policy.nonRefundable,
      freeCancellationUntil: policy.freeCancellationUntil,
    },
    holdSeconds: settings.holdSeconds,
  };
}

export type CommitOutcome =
  | { status: 'completed' }
  | { status: 'payment_required' }
  | { status: 'stale'; quote: ChangeQuoteResponse }
  | { status: 'not_allowed'; reason: string };

/**
 * Commits a stored date-change quote after re-pricing it, so a stale or
 * tampered quote can never move the booking. If money is due, the change is
 * held as pending payment; a credit creates a refund ledger entry.
 */
export async function commitChange(
  r: StoredReservation,
  quoteId: string,
  clock: Clock,
  executor: Executor = db,
): Promise<CommitOutcome> {
  const settings = await getManageSettings();
  const quoteRow = await getStoredQuote(quoteId, executor);
  const { reservationVersion, ...storedPolicy } = (quoteRow?.policy ??
    {}) as PendingChange['policy'] & { reservationVersion?: string | null };
  const stored = quoteRow
    ? {
        id: quoteRow.id,
        reference: quoteRow.reference,
        checkIn: quoteRow.checkIn,
        checkOut: quoteRow.checkOut,
        breakdown: quoteRow.breakdown as unknown as CheckoutBreakdown,
        oldTotalMinor: quoteRow.oldTotalMinor,
        newTotalMinor: quoteRow.newTotalMinor,
        settle: quoteRow.settle as 'now' | 'at_hotel',
        roomReassigned: quoteRow.roomReassigned,
        policy: storedPolicy,
        expiresAt: quoteRow.expiresAt.getTime(),
      }
    : null;
  if (
    !stored ||
    stored.reference !== r.reference ||
    stored.expiresAt < Date.now()
  ) {
    return {
      status: 'stale',
      quote: {
        status: 'not_allowed',
        reason: ERROR_MESSAGES.QUOTE_EXPIRED,
      },
    };
  }
  // Re-check everything: rules, availability and price. The client's numbers are never trusted.
  const fresh = await quoteChange(
    r,
    { checkIn: stored.checkIn, checkOut: stored.checkOut },
    clock,
    executor,
  );
  if (fresh.status === 'not_allowed')
    return { status: 'not_allowed', reason: fresh.reason };
  if (
    fresh.status !== 'ok' ||
    !r.version ||
    reservationVersion !== r.version ||
    fresh.oldTotalMinor !== stored.oldTotalMinor ||
    fresh.newTotalMinor !== stored.newTotalMinor ||
    (r.mode === 'full' && r.paidMinor > 0 ? 'now' : 'at_hotel') !==
      stored.settle ||
    !isDeepStrictEqual(fresh.breakdown, stored.breakdown) ||
    !isDeepStrictEqual(fresh.newPolicy, {
      nonRefundable: stored.policy.nonRefundable,
      freeCancellationUntil: stored.policy.freeCancellationUntil,
    })
  )
    return { status: 'stale', quote: fresh };

  const target = await findAvailableRoom(
    r.roomTypeId,
    stored.checkIn,
    stored.checkOut,
    executor,
    r.id,
  );
  if (!target)
    return {
      status: 'not_allowed',
      reason: ERROR_MESSAGES.ROOM_UNAVAILABLE_DATES,
    };
  const diff = stored.newTotalMinor - stored.oldTotalMinor;
  if (diff > 0 && stored.settle === 'now') {
    const pending: PendingChange = {
      changeId: newId(),
      roomId: target.id,
      checkIn: stored.checkIn,
      checkOut: stored.checkOut,
      breakdown: stored.breakdown,
      totalMinor: stored.newTotalMinor,
      amountDueMinor: diff,
      holdExpiresAt: Date.now() + settings.holdSeconds * 1000,
      method: null,
      status: 'awaiting_payment',
      roomReassigned: target.id !== r.roomId,
      policy: stored.policy,
    };
    r.pendingChange = pending;
    logEvent(
      r,
      'change_requested',
      `New dates ${formatRange(stored.checkIn, stored.checkOut)} are held while you pay.`,
      'guest',
    );
    await saveStoredReservation(r, executor);
    return { status: 'payment_required' };
  }

  const refund = diff < 0 && stored.settle === 'now' ? -diff : 0;
  r.roomId = target.id;
  applyStayChange(r, {
    checkIn: stored.checkIn,
    checkOut: stored.checkOut,
    breakdown: stored.breakdown,
    totalMinor: stored.newTotalMinor,
    paidDeltaMinor: 0,
    policy: stored.policy,
  });
  if (refund > 0) {
    const manual = r.method === 'bank_transfer';
    const onlineProvider =
      r.paymentProvider && isPaymentProviderId(r.paymentProvider)
        ? r.paymentProvider
        : null;
    const refundStatus: RefundStatus =
      !manual && onlineProvider && r.paymentReference
        ? 'initiated'
        : 'pending_manual';
    r.refunds.push(
      ...(await requestReservationRefund(
        executor,
        r.id,
        refund,
        'Difference for new dates',
      )),
    );
    logEvent(
      r,
      refundStatus === 'pending_manual'
        ? 'refund_pending_manual'
        : 'refund_initiated',
      'Difference for your new dates',
    );
  }
  notify(r, 'booking_changed', SUCCESS_MESSAGES.UPDATED_BOOKING_EMAILED);
  await saveStayChange(r, stored.breakdown.extras, executor);
  await deleteStoredQuote(quoteId, executor);
  return { status: 'completed' };
}
