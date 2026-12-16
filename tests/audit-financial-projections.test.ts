import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  guestCancellation,
  guestPaymentLabel,
} from '../lib/booking/guest-financials';
import type { StoredReservation } from '../lib/booking/model';
import { cancellationRefundCopy } from '../lib/booking/refund-copy';
import { zonedClock } from '../lib/dates';
import { previewCancellation } from '../lib/manage/rules';
import { computePaymentSummary } from '../lib/payments/reconciliation';
import { paymentReportPeriod } from '../lib/payments/report-period';
import {
  computeBalanceDue,
  computePaymentState,
  shouldConfirmAfterPayment,
} from '../lib/reservations/payment-state';

const timeZone = 'Africa/Lagos';
const now = new Date('2026-12-16T14:00:00.000Z');
const paymentFixture = {
  mode: 'full',
  method: 'bank_transfer',
  status: 'confirmed',
  totals: { totalMinor: 100_000 },
  paidMinor: 100_000,
  refundedMinor: 20_000,
  pendingRefundMinor: 0,
  refunds: [],
  cancellation: null,
  snapshot: {
    policy: {
      cancellation: {
        nonRefundable: false,
        freeCancellationUntil: null,
        note: 'charges apply',
      },
      afterDeadline: { kind: 'refund_percent', percent: 50 },
    },
    breakdown: { roomSubtotalMinor: 100_000, lines: [] },
  },
} as unknown as StoredReservation;

test('cancellation preview explains prior credits without changing the refund policy basis', () => {
  const settings = {
    minNoticeHours: 48,
    maxChanges: 1,
    refundTimeline: '7 days',
    manualRefundTimeline: '2 days',
    quoteTtlMinutes: 15,
    holdSeconds: 1000,
  };
  const preview = (pendingRefundMinor: number) =>
    previewCancellation(
      { ...paymentFixture, pendingRefundMinor },
      zonedClock(now, timeZone),
      settings,
    );
  const p = preview(5_000);
  assert.deepEqual(
    [
      p.paidMinor,
      p.alreadyRefundedMinor,
      p.pendingRefundMinor,
      p.refundMinor,
      p.retainedMinor,
    ],
    [100_000, 20_000, 5_000, 25_000, 50_000],
  );
  const q = preview(40_000);
  assert.equal(q.refundMinor, 0);
  assert.equal(q.refundMethod, 'none');
  assert.equal(q.timeline, null);
  assert.equal(q.retainedMinor, 40_000);
});

test('settled and pending cancellation refunds exclude a prior price adjustment', () => {
  const base = {
    ...paymentFixture,
    status: 'cancelled' as const,
    cancelledAt: now.getTime(),
  };
  const prior = {
    id: 'prior',
    at: now.getTime(),
    amountMinor: 20_000,
    method: 'manual_bank' as const,
    status: 'processed' as const,
    reason: 'Date change refund',
  };
  const paid = {
    ...prior,
    id: 'paid',
    amountMinor: 10_000,
    reason: 'Cancellation refund: hotel_maintenance',
  };
  const pending = {
    ...paid,
    id: 'pending',
    amountMinor: 20_000,
    status: 'pending_manual' as const,
  };
  const partial = guestCancellation({
    ...base,
    refunds: [prior, paid, pending],
  })!;
  assert.equal(partial.refundStatus, 'partially_processed');
  assert.equal(partial.refundProcessedMinor, 10_000);
  assert.equal(partial.refundPendingMinor, 20_000);
  assert.match(cancellationRefundCopy(partial), /₦100.00 has been refunded/);
  assert.equal(guestPaymentLabel(base, partial), 'Refund partly paid');
  const settled = guestCancellation({
    ...base,
    refunds: [prior, paid, { ...pending, status: 'processed' }],
  })!;
  assert.equal(settled.refundStatus, 'processed');
  assert.equal(settled.refundProcessedMinor, 30_000);
  assert.equal(settled.refundPendingMinor, 0);
  assert.equal(guestPaymentLabel(base, settled), 'Refund paid');
  assert.doesNotMatch(cancellationRefundCopy(settled), /pending|will refund/);
  const failed = guestCancellation({
    ...base,
    refunds: [prior, paid, { ...pending, status: 'failed' }],
  })!;
  assert.equal(failed.refundStatus, 'attention_required');
  assert.equal(failed.refundProcessedMinor, 10_000);
});

test('payment labels follow net receipts, and expired holds no longer show receivables', () => {
  assert.equal(guestPaymentLabel(paymentFixture, null), 'Partially paid');
  assert.equal(
    guestPaymentLabel({ ...paymentFixture, paidMinor: 120_000 }, null),
    'Paid',
  );
  assert.equal(computePaymentState(100_000, 120_000, 20_000), 'fully_paid');
  assert.equal(computePaymentState(100_000, 100_000, 20_000), 'deposit_paid');
  assert.equal(computePaymentState(100_000, 100_000, 100_000), 'refunded');
  assert.equal(computeBalanceDue(100_000, 0, 0, 'expired'), 0);
  assert.equal(
    computeBalanceDue(100_000, 100_000, 20_000, 'confirmed'),
    20_000,
  );
});

test('refund-only periods preserve the full negative cash flow, not zero', () => {
  const p = computePaymentSummary({
    range: { from: '', to: '', label: 'test' },
    currentPayments: [
      {
        id: 'refund',
        amountMinor: 10_005,
        status: 'paid',
        type: 'refund',
        method: 'bank_transfer',
        provider: 'bank_transfer',
        createdAt: now,
        paidAt: now,
        reconciled: true,
      },
    ],
  });
  assert.equal(p.collectedMinor, 0);
  assert.equal(p.refundsMinor, 10_005);
  assert.equal(p.netRevenueMinor, -10_005);
});

test('period boundaries use hotel calendar and the full local day', () => {
  const p = paymentReportPeriod('today', '2026-12-16', timeZone);
  assert.equal(p.from.toISOString(), '2026-12-15T23:00:00.000Z');
  assert.equal(p.to.toISOString(), '2026-12-16T22:59:59.999Z');
  assert.equal(p.previousTo.toISOString(), '2026-12-15T22:59:59.999Z');
});

test('instant confirmation requires the deposit to remain covered after refunds', () => {
  const booking = {
    status: 'pending',
    confirmationMode: 'instant',
    depositRequiredMinor: 50_000,
    totalMinor: 100_000,
  } as const;
  const ledger = { paidMinor: 60_000, refundedMinor: 10_000 };
  assert.equal(
    shouldConfirmAfterPayment(booking, { ...ledger, refundedMinor: 10_001 }),
    false,
  );
  assert.equal(shouldConfirmAfterPayment(booking, ledger), true);
  assert.equal(
    shouldConfirmAfterPayment({ ...booking, status: 'cancelled' }, ledger),
    false,
  );
  assert.equal(shouldConfirmAfterPayment(booking, null), false);
});
