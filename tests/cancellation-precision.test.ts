import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cancellationDeadline, zonedClock } from '../lib/dates';
import { formatHotelDateTime, formatMinorExact } from '../lib/format';
import { calculateRefund, type RefundInput } from '../lib/manage/refund';
import { projectAdminPolicySnapshot } from '../lib/reservations/policy-snapshot';
import type { ReservationSnapshot } from '../types/booking.types';

const checkIn = '2026-12-17';
const timeZone = 'Africa/Lagos';
const deadline = cancellationDeadline(checkIn, '14:00', 48, timeZone);
const snapshot: Pick<ReservationSnapshot, 'policy' | 'times'> = {
  policy: {
    cancellation: {
      nonRefundable: false,
      freeCancellationUntil: null,
      note: 'Cancellation charges apply.',
    },
    checkInRules: '',
    checkOutRules: '',
    houseRules: ['No pets.'],
    idRequired: true,
    idText: '',
    freeCancellationHours: 48,
    afterDeadline: { kind: 'refund_percent', percent: 50 },
  },
  times: {
    checkIn: '14:00',
    checkOut: '12:00',
    checkIn24: '14:00',
    checkOut24: '12:00',
    timeZone,
  },
};
const input: RefundInput = {
  policy: snapshot.policy,
  mode: 'full',
  method: 'bank_transfer',
  paidMinor: 16_366_875,
  totalMinor: 16_366_875,
  firstNightMinor: 5_455_625,
  clock: zonedClock(new Date('2026-12-16T08:27:00Z'), timeZone),
  timelines: { original: '5 days', manual: '10 days' },
};

test('a 50% late refund rounds a half-kobo to the guest and keeps the exact remainder', () => {
  const result = calculateRefund(input);
  assert.equal(result.refundMinor, 8_183_438);
  assert.equal(result.retainedMinor, 8_183_437);
  assert.equal(result.refundMinor + result.retainedMinor, input.paidMinor);
  assert.equal(result.refundMethod, 'manual_bank');
  assert.equal(formatMinorExact(result.refundMinor), '₦81,834.38');
  assert.equal(formatMinorExact(result.retainedMinor), '₦81,834.37');
});

test('fractional percentages round an exact half-kobo up rather than losing it to floating point', () => {
  const result = calculateRefund({
    ...input,
    paidMinor: 5_000,
    policy: {
      ...input.policy,
      afterDeadline: { kind: 'refund_percent', percent: 0.57 },
    },
  });
  assert.equal(result.refundMinor, 29);
  assert.equal(result.retainedMinor, 4_971);
});

test('first-night retention keeps kobo and cannot exceed the deposit', () => {
  const policy = {
    ...input.policy,
    afterDeadline: { kind: 'first_night' as const },
  };
  const result = calculateRefund({ ...input, policy });
  assert.equal(result.retainedMinor, input.firstNightMinor);
  assert.equal(result.refundMinor, input.paidMinor - input.firstNightMinor);
  const smallerDeposit = calculateRefund({
    ...input,
    mode: 'deposit',
    paidMinor: 3_000_001,
    policy,
  });
  assert.equal(smallerDeposit.retainedMinor, 3_000_001);
  assert.equal(smallerDeposit.refundMinor, 0);
});

test('at the saved cutoff the guest still receives all of the exact amount paid', () => {
  const result = calculateRefund({
    ...input,
    policy: {
      ...input.policy,
      cancellation: {
        ...input.policy.cancellation,
        freeCancellationUntil: deadline,
      },
    },
    clock: zonedClock(new Date(deadline.instant), timeZone),
  });
  assert.equal(result.refundMinor, input.paidMinor);
  assert.equal(result.retainedMinor, 0);
});

test('admin shows the booking cutoff at 14:00 Lagos time without offering a past window', () => {
  const currentSchedule = { checkInTime: '10:00', checkOutTime: '09:00' };
  const view = projectAdminPolicySnapshot(snapshot, checkIn, currentSchedule);
  assert.equal(view.cancellationState, 'no_free_window');
  assert.equal(view.cancellationCutoff, '2026-12-15T13:00:00.000Z');
  assert.match(
    formatHotelDateTime(view.cancellationCutoff!, view.timeZone),
    /14:00/,
  );
  assert.equal(view.checkInTime, '14:00');
  assert.equal(view.checkOutTime, '12:00');
  assert.deepEqual(view.houseRules, ['No pets.']);
});

test('an explicit saved cutoff takes precedence over a recomputed deadline', () => {
  const saved = cancellationDeadline(checkIn, '14:00', 24, timeZone);
  const view = projectAdminPolicySnapshot(
    {
      ...snapshot,
      policy: {
        ...snapshot.policy,
        cancellation: {
          ...snapshot.policy.cancellation,
          freeCancellationUntil: saved,
        },
      },
    },
    checkIn,
  );
  assert.equal(view.cancellationState, 'free_window');
  assert.equal(view.cancellationCutoff, saved.instant);
});

test('admin does not invent cutoffs for non-refundable or legacy reservations', () => {
  const nonRefundable = projectAdminPolicySnapshot(
    {
      ...snapshot,
      policy: {
        ...snapshot.policy,
        cancellation: { ...snapshot.policy.cancellation, nonRefundable: true },
      },
    },
    checkIn,
  );
  assert.equal(nonRefundable.cancellationState, 'non_refundable');
  assert.equal(nonRefundable.cancellationCutoff, null);
  const legacy = projectAdminPolicySnapshot(null, checkIn);
  assert.equal(legacy.cancellationState, 'not_recorded');
  assert.equal(legacy.cancellationCutoff, null);
});
