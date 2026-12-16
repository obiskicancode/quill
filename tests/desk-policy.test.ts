import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

import { installmentDue } from '../lib/reservations/ledger';
import { requiredPayment } from '../lib/reservations/pricing';
import { departureSchema } from '../schemas/departure.schema';
import {
  createReservationSchema,
  recordPaymentSchema,
} from '../schemas/reservation.schema';

test('desk input rejects blank contacts, reversed nights and excessive concessions', () => {
  const valid = {
    roomTypeId: randomUUID(),
    guest: { fullName: 'Fixture Guest', phone: '+2348000000000' },
    noEmail: true,
    checkIn: '2028-02-29',
    checkOut: '2028-03-01',
    adults: 1,
    paymentChoice: { mode: 'pay_at_hotel' },
    termsAcceptedByStaff: true,
    idempotencyKey: randomUUID(),
  };
  assert.ok(createReservationSchema.safeParse(valid).success);
  for (const invalid of [
    { guest: { ...valid.guest, phone: '       ' } },
    { guest: { ...valid.guest, fullName: '    ' } },
    { checkOut: '2028-02-28' },
    { checkOut: valid.checkIn },
    { discount: { type: 'percentage', value: 125, reason: 'test' } },
  ]) {
    assert.equal(
      createReservationSchema.safeParse({ ...valid, ...invalid }).success,
      false,
    );
  }
});
test('remaining installments and final kobo are collectible without rounding above the stay total', () => {
  assert.equal(requiredPayment(8145000, 'deposit', 30), 2443500);
  assert.equal(requiredPayment(179, 'deposit', 100), 179);
  assert.equal(requiredPayment(179, 'pay_at_hotel', 30), 0);
  const totals = { totalMinor: 10000, dueNowMinor: 5000 };
  assert.equal(
    installmentDue({ totals, paidMinor: 4999, refundedMinor: 0 }),
    1,
  );
  assert.equal(
    installmentDue({ totals, paidMinor: 5500, refundedMinor: 100 }),
    0,
  );
  const receipt = {
    version: '1',
    type: 'balance',
    method: 'cash',
    reference: 'CASH-1',
    idempotencyKey: randomUUID(),
  };
  for (const amountMinor of [0, -1, 0.5])
    assert.equal(
      recordPaymentSchema.safeParse({ ...receipt, amountMinor }).success,
      false,
    );
  assert.ok(
    recordPaymentSchema.safeParse({ ...receipt, amountMinor: 1 }).success,
  );
});
test('checkout cannot accept incomplete credit or unsigned reductions', () => {
  for (const invalid of [
    { credit: { payer: '  ', reason: 'invoice', dueDate: '2028-02-29' } },
    { credit: { payer: 'Company', reason: 'invoice' } },
    { adjustment: { lines: [], reason: 'early' } },
    {
      adjustment: {
        lines: [{ date: '2028-02-29', amountMinor: -1 }],
        reason: 'early',
      },
    },
    {
      adjustment: {
        lines: [{ date: '2028-02-29', amountMinor: 1 }],
        reason: '   ',
      },
    },
    { approvedBy: randomUUID() },
  ]) {
    assert.equal(departureSchema.safeParse(invalid).success, false);
  }
});
