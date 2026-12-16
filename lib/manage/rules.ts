import { ERROR_MESSAGES } from '@/constants/error-messages';
import { cancellationDeadline, clockInstant, zonedInstant } from '@/lib/dates';
import type { ActionGate } from '@/types/base.types';
import type { PolicySnapshot } from '@/types/booking.types';
import type { PolicySummary } from '@/types/checkout.types';
import type { Clock, ISODate } from '@/types/dates.types';
import type {
  CancellationPreview,
  GuestAllowedActions,
  ManageSettings,
} from '@/types/manage.types';

import type { StoredReservation } from '../booking/store';
import { calculateRefund } from './refund';

/** Server-side rules for what a guest may do to a booking. Every mutation re-checks these. */

const CANCELLABLE = [
  'pending_payment',
  'awaiting_transfer',
  'awaiting_verification',
  'pending_approval',
  'reserved_pay_at_hotel',
  'confirmed',
];
const CHANGEABLE = ['confirmed', 'pending_approval', 'reserved_pay_at_hotel'];
const FINISHED = [
  'checked_out',
  'cancelled',
  'expired',
  'no_show',
  'payment_failed',
];
const EXTRAS_OK = [
  'confirmed',
  'pending_approval',
  'reserved_pay_at_hotel',
  'checked_in',
];

const yes: ActionGate = { allowed: true };
const no = (reason: string): ActionGate => ({ allowed: false, reason });

/** Minutes from hotel-local "now" until check-in time. Negative once check-in has passed. */
export function minutesUntilCheckIn(
  clock: Clock,
  checkIn: ISODate,
  time24: string,
  timeZone = clock.timeZone ?? 'Africa/Lagos',
): number {
  return (
    (zonedInstant(checkIn, time24, timeZone) - clockInstant(clock, timeZone)) /
    60_000
  );
}

/** The free-cancellation deadline for a stay, using the rule saved on the booking (hours before check-in). */
export function freeDeadline(
  policy: Pick<PolicySnapshot, 'cancellation' | 'freeCancellationHours'>,
  checkIn: ISODate,
  checkIn24: string,
  clock: Clock,
  timeZone = clock.timeZone ?? 'Africa/Lagos',
): PolicySummary {
  if (policy.cancellation.nonRefundable)
    return {
      nonRefundable: true,
      freeCancellationUntil: null,
      note: 'Non-refundable',
    };
  if (policy.freeCancellationHours !== null) {
    const deadline = cancellationDeadline(
      checkIn,
      checkIn24,
      policy.freeCancellationHours,
      timeZone,
    );
    const passed = Date.parse(deadline.instant) < clockInstant(clock, timeZone);
    if (!passed)
      return {
        nonRefundable: false,
        freeCancellationUntil: deadline,
        note: 'Free cancellation',
      };
  }
  return {
    nonRefundable: false,
    freeCancellationUntil: null,
    note: 'Cancellation charges apply. See the Cancellation Policy.',
  };
}

/**
 * The guest's permitted actions and the reason for each blocked one, evaluated
 * against the saved booking, the hotel clock and the manage settings.
 */
export function allowedActions(
  r: StoredReservation,
  clock: Clock,
  s: ManageSettings,
): GuestAllowedActions {
  const checkIn24 = r.snapshot.times.checkIn24;
  const until = r.stay.checkIn
    ? minutesUntilCheckIn(
        clock,
        r.stay.checkIn,
        checkIn24,
        r.snapshot.times.timeZone,
      )
    : -1;

  const cancelReasons: Record<string, string> = {
    checked_in: ERROR_MESSAGES.ALREADY_CHECKED_IN_EARLY_LEAVE,
    checked_out: ERROR_MESSAGES.STAY_COMPLETE_NOTHING_TO_CANCEL,
    cancelled: ERROR_MESSAGES.BOOKING_ALREADY_CANCELLED,
    expired: ERROR_MESSAGES.BOOKING_EXPIRED_CANNOT_CANCEL,
    no_show: ERROR_MESSAGES.NO_SHOW_CANNOT_CANCEL_ONLINE,
    payment_failed: ERROR_MESSAGES.PAYMENT_FAILED_NOTHING_TO_CANCEL,
  };
  const canCancel = CANCELLABLE.includes(r.status)
    ? yes
    : no(
        cancelReasons[r.status] ?? ERROR_MESSAGES.BOOKING_CANNOT_CANCEL_ONLINE,
      );

  let canChangeDates: ActionGate;
  if (r.pendingChange)
    canChangeDates = no(ERROR_MESSAGES.DATE_CHANGE_AWAITING_PAYMENT);
  else if (FINISHED.includes(r.status) || r.status === 'checked_in')
    canChangeDates = no(ERROR_MESSAGES.CANNOT_CHANGE_DATES_ONLINE_STATUS);
  else if (!CHANGEABLE.includes(r.status))
    canChangeDates = no(ERROR_MESSAGES.CANNOT_CHANGE_DATES_PAYMENT_PENDING);
  else if (until <= 0) canChangeDates = no(ERROR_MESSAGES.CHECKIN_PASSED);
  else if (until < s.minNoticeHours * 60)
    canChangeDates = no(ERROR_MESSAGES.CHANGE_WINDOW(s.minNoticeHours));
  else if (r.changeCount >= s.maxChanges)
    canChangeDates = no(ERROR_MESSAGES.MAX_DATE_CHANGES(r.changeCount));
  else canChangeDates = yes;

  const canEditDetails = FINISHED.includes(r.status)
    ? no(ERROR_MESSAGES.DETAILS_CANNOT_EDIT_STATUS)
    : yes;
  const canAddExtras = !r.snapshot.addExtras.supported
    ? no(ERROR_MESSAGES.ADD_EXTRAS_NOT_OFFERED)
    : EXTRAS_OK.includes(r.status)
      ? yes
      : no(ERROR_MESSAGES.EXTRAS_CANNOT_ADD_STATUS);

  return {
    canCancel,
    canChangeDates,
    canEditDetails,
    canAddExtras,
    changesRemaining: Math.max(0, s.maxChanges - r.changeCount),
  };
}

/** First night's share of the total, tax and charges included. */
export function firstNightMinor(r: StoredReservation): number {
  const b = r.snapshot.breakdown;
  const first = b.lines[0]?.rateMinor ?? 0;
  return b.roomSubtotalMinor > 0
    ? Math.round((r.totals.totalMinor * first) / b.roomSubtotalMinor)
    : 0;
}

/** What cancelling right now would do. Uses the policy snapshot saved on the booking. */
export function previewCancellation(
  r: StoredReservation,
  clock: Clock,
  s: ManageSettings,
): CancellationPreview {
  const result = calculateRefund({
    policy: r.snapshot.policy,
    mode: r.mode,
    method: r.method,
    paidMinor: r.paidMinor,
    totalMinor: r.totals.totalMinor,
    firstNightMinor: firstNightMinor(r),
    clock,
    timelines: { original: s.refundTimeline, manual: s.manualRefundTimeline },
  });
  const alreadyRefundedMinor = r.refundedMinor;
  const pendingRefundMinor = r.pendingRefundMinor ?? 0;
  const refundMinor = Math.max(
    0,
    result.refundMinor - alreadyRefundedMinor - pendingRefundMinor,
  );
  return {
    ...result,
    refundMinor,
    retainedMinor: Math.max(
      0,
      r.paidMinor - alreadyRefundedMinor - pendingRefundMinor - refundMinor,
    ),
    refundMethod: refundMinor > 0 ? result.refundMethod : 'none',
    timeline: refundMinor > 0 ? result.timeline : null,
    paidMinor: r.paidMinor,
    alreadyRefundedMinor,
    pendingRefundMinor,
    totalMinor: r.totals.totalMinor,
    evaluatedAt: new Date().toISOString(),
  };
}
