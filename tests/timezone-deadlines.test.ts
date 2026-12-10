import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cancellationDeadline, zonedClock, zonedInstant } from '../lib/dates';
import { calculateRefund } from '../lib/manage/refund';

test('elapsed cancellation hours cross DST independently of the host zone', () => {
  assert.deepEqual(
    cancellationDeadline('2027-03-14', '14:00', 24, 'America/New_York'),
    {
      date: '2027-03-13',
      time: '13:00',
      instant: '2027-03-13T18:00:00.000Z',
    },
  );
  assert.deepEqual(
    cancellationDeadline('2027-11-07', '14:00', 24, 'America/New_York'),
    {
      date: '2027-11-06',
      time: '15:00',
      instant: '2027-11-06T19:00:00.000Z',
    },
  );
  assert.equal(
    new Date(
      zonedInstant('2027-03-14', '02:30', 'America/New_York'),
    ).toISOString(),
    '2027-03-14T07:30:00.000Z',
  );
  assert.equal(
    new Date(
      zonedInstant('2027-11-07', '01:30', 'America/New_York'),
    ).toISOString(),
    '2027-11-07T05:30:00.000Z',
  );
});
test('the second occurrence of a DST fold cannot extend a saved refund deadline', () => {
  const deadline = cancellationDeadline(
    '2027-11-07',
    '01:30',
    0,
    'America/New_York',
  );
  const base = {
    policy: {
      cancellation: {
        nonRefundable: false,
        freeCancellationUntil: deadline,
        note: 'Free cancellation',
      },
      afterDeadline: { kind: 'full' as const },
    },
    mode: 'full' as const,
    method: 'online' as const,
    paidMinor: 10000,
    totalMinor: 10000,
    firstNightMinor: 10000,
    timelines: { original: 'days', manual: 'days' },
  };
  assert.equal(
    calculateRefund({
      ...base,
      clock: zonedClock(new Date('2027-11-07T05:20:00Z'), 'America/New_York'),
    }).refundMinor,
    10000,
  );
  assert.equal(
    calculateRefund({
      ...base,
      clock: zonedClock(new Date('2027-11-07T06:20:00Z'), 'America/New_York'),
    }).refundMinor,
    0,
  );
});
