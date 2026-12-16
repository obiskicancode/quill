import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rateRuleFormSchema } from '../components/admin/inventory/form-schemas';
import { zonedClock } from '../lib/dates';
import { resolveNightlyRate } from '../lib/rate-resolution';
import { fetchAvailability } from '../lib/rooms/availability';
import {
  activeFreeCancellationDeadline,
  allowsParty,
  arrivalRestriction,
  minimumStay,
} from '../lib/rooms/stay-rules';
import { RateRuleInputSchema } from '../schemas/inventory.schema';

const starts = '2027-01-01';
const ends = '2027-12-31';
const form = {
  name: 'Long stay',
  roomTypeId: '',
  startDate: starts,
  endDate: ends,
  adjustmentType: 'percent_markup',
  adjustmentInput: '-5.25',
  minNights: '7',
  maxNights: '13',
  isActive: true,
};

test('valid property-wide rules retain cents and amount discounts stay signed', () => {
  const all = rateRuleFormSchema.parse(form);
  assert.equal(all.roomTypeId, null);
  assert.equal(RateRuleInputSchema.parse(all).adjustmentValue, -525);
  const fixed = rateRuleFormSchema.parse({
    ...form,
    adjustmentType: 'amount_markup',
    adjustmentInput: '-1,250.99',
  });
  assert.equal(fixed.adjustmentValue, -125099);
});

test('form and endpoint reject negative fixed rates, excess discount and impossible bounds', () => {
  const api = rateRuleFormSchema.parse(form);
  assert.equal(
    RateRuleInputSchema.safeParse({ ...api, adjustmentValue: -10_001 }).success,
    false,
  );
  assert.equal(
    RateRuleInputSchema.safeParse({
      ...api,
      adjustmentType: 'fixed_price',
      adjustmentValue: -1,
    }).success,
    false,
  );
  assert.equal(
    RateRuleInputSchema.safeParse({ ...api, minNights: 14 }).success,
    false,
  );
  assert.equal(
    rateRuleFormSchema.safeParse({ ...form, adjustmentInput: '-110' }).success,
    false,
  );
  assert.equal(
    rateRuleFormSchema.safeParse({ ...form, adjustmentInput: '-10percent' })
      .success,
    false,
  );
  assert.equal(
    rateRuleFormSchema.safeParse({
      ...form,
      adjustmentInput: '-1',
      adjustmentType: 'fixed_price',
    }).success,
    false,
  );
  assert.equal(
    rateRuleFormSchema.safeParse({ ...form, minNights: '14' }).success,
    false,
  );
});

test('rate rules compare the real price change, not raw mismatched units', () => {
  const base = {
    roomTypeId: 'room',
    date: '2027-02-04',
    basePriceMinor: 1_000_000,
    weekendPriceMinor: null,
  };
  const common = {
    roomTypeId: null,
    startDate: starts,
    endDate: ends,
    priority: 10,
    isActive: true,
    name: 'Test',
    daysOfWeek: null,
    minNights: null,
    maxNights: null,
  };
  const a = {
    ...common,
    id: 'a',
    adjustmentType: 'fixed_price' as const,
    adjustmentValue: 1500,
  };
  const b = {
    ...common,
    id: 'b',
    adjustmentType: 'percent_markup' as const,
    adjustmentValue: 1500,
  };
  // A 15% markup on 10,250 kobo lands exactly at 11,787.5.
  assert.equal(
    resolveNightlyRate({ ...base, basePriceMinor: 10_250, activeRules: [b] })
      .resolvedRateMinor,
    11_788,
  );
  for (const activeRules of [
    [a, b],
    [b, a],
  ]) {
    assert.equal(
      resolveNightlyRate({ ...base, activeRules }).resolvedRateMinor,
      1500,
    );
  }
  const legacy = { ...b, adjustmentValue: -11_000 };
  assert.equal(
    resolveNightlyRate({ ...base, activeRules: [legacy] }).resolvedRateMinor,
    base.basePriceMinor,
  );
  const tie = { ...b, id: 'z', adjustmentValue: -1500 };
  for (const activeRules of [
    [tie, b],
    [b, tie],
  ]) {
    assert.equal(
      resolveNightlyRate({ ...base, activeRules }).winningRule?.id,
      'b',
    );
  }
});

test('search and quote rules share child, min-stay, cutoff and booking horizon', () => {
  const clock = zonedClock(new Date('2027-02-04T15:30:00Z'), 'Africa/Lagos');
  const rules = { sameDayCutoff: '16:00', bookingWindowDays: 2 };
  assert.equal(
    arrivalRestriction('2027-02-04', clock, rules),
    'same-day-cutoff',
  );
  assert.equal(arrivalRestriction('2027-02-06', clock, rules), null);
  assert.equal(
    arrivalRestriction('2027-02-07', clock, rules),
    'booking-window',
  );
  assert.equal(allowsParty(false, 1), false);
  assert.equal(minimumStay(3, 2), 3);
});

test('Lagos free-cancellation remains offered at the exact instant, not later that day', () => {
  const timeZone = 'Africa/Lagos';
  const atCutoff = zonedClock(new Date('2027-02-04T13:00:00Z'), timeZone);
  const passed = zonedClock(new Date('2027-02-04T13:00:00.001Z'), timeZone);
  assert.equal(
    activeFreeCancellationDeadline(
      '2027-02-06',
      '14:00',
      48,
      false,
      timeZone,
      atCutoff,
    )?.time,
    '14:00',
  );
  assert.equal(
    activeFreeCancellationDeadline(
      '2027-02-06',
      '14:00',
      48,
      false,
      timeZone,
      passed,
    ),
    null,
  );
  assert.equal(
    activeFreeCancellationDeadline(
      '2027-02-06',
      '14:00',
      48,
      true,
      timeZone,
      atCutoff,
    ),
    null,
  );
});

test('public availability filters disallowed children and the hotel minimum before inventory', async () => {
  const room = {
    id: 'room',
    name: 'Room',
    maxAdults: 2,
    maxChildren: 1,
    basePriceNgn: 10000,
    weekendPriceNgn: null,
    showPrice: true,
    minStayNights: 1,
  };
  const stay = {
    checkIn: '2027-02-05',
    checkOut: '2027-02-06',
    adults: 2,
    children: 1,
  };
  const policy = {
    clock: zonedClock(new Date('2027-02-04T13:00:00Z'), 'Africa/Lagos'),
    childrenAllowed: false,
    minNights: 3,
    bookingWindowDays: 7,
    sameDayCutoff: '16:00',
  };
  assert.deepEqual(await fetchAvailability(stay, [room], undefined, policy), {
    room: { status: 'over-capacity', maxAdults: 2, maxChildren: 0 },
  });
  assert.deepEqual(
    await fetchAvailability(
      { ...stay, children: 0 },
      [room],
      undefined,
      policy,
    ),
    {
      room: {
        status: 'min-stay',
        minNights: 3,
        suggestedCheckOut: '2027-02-08',
      },
    },
  );
});
