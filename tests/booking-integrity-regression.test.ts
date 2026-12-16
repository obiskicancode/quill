import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RateRule } from '../db/types';
import { isValidDate, zonedClock } from '../lib/dates';
import { mapRateRule } from '../lib/db/mappers/rooms.mapper';
import { resolveNightlyRate } from '../lib/rate-resolution';
import { priceStay } from '../lib/rooms/pricing';
import { quoteRequestSchema } from '../schemas/checkout.schema';
import type { HotelPricingSettings, RoomDetail } from '../types/rooms.types';

test('guest and admin pricing preserve rule units, room scope and year', () => {
  const rule = {
    id: 'a',
    name: '20 percent',
    roomTypeId: 'room-a',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    adjustmentType: 'percent_markup',
    adjustmentValue: 2000,
    isActive: true,
    priority: 10,
    daysOfWeek: null,
    minNights: null,
    maxNights: null,
  } as RateRule;
  const room = {
    id: 'room-a',
    basePriceMinor: 100000,
    weekendPriceMinor: null,
    extraBed: { available: false },
    taxesIncluded: false,
  } as RoomDetail;
  const hotel = {
    rateRules: [mapRateRule(rule)],
    taxPercent: 0,
    serviceChargePercent: 0,
    freeCancellationHours: null,
  } as HotelPricingSettings;
  const expected = resolveNightlyRate({
    roomTypeId: room.id,
    date: '2026-12-07',
    basePriceMinor: 100000,
    weekendPriceMinor: null,
    activeRules: [rule],
  }).resolvedRateMinor;
  assert.equal(
    priceStay(
      room,
      hotel,
      '2026-12-07',
      '2026-12-08',
      false,
      zonedClock(new Date('2026-12-05T12:00:00Z')),
    ).totalMinor,
    expected,
  );
  assert.equal(expected, 120000);
  assert.equal(
    priceStay(
      { ...room, id: 'other' },
      hotel,
      '2026-12-07',
      '2026-12-08',
      false,
      zonedClock(new Date('2026-12-05T12:00:00Z')),
    ).totalMinor,
    100000,
  );
  assert.equal(
    priceStay(
      room,
      hotel,
      '2027-12-07',
      '2027-12-08',
      false,
      zonedClock(new Date('2026-12-05T12:00:00Z')),
    ).totalMinor,
    100000,
  );
});
test('calendar validation rejects normalized impossible dates', () => {
  assert.equal(isValidDate('2027-02-31'), false);
  assert.equal(isValidDate('2028-02-29'), true);
  assert.equal(
    quoteRequestSchema.safeParse({
      room: 'a',
      checkIn: '2027-02-31',
      checkOut: '2027-03-05',
      adults: 1,
      children: 0,
      extraBed: false,
      extras: [],
    }).success,
    false,
  );
});
