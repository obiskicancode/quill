import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  checkPayoutIdempotency,
  computePaymentSummary,
  reconcilePayment,
  unreconcilePayment,
  validateManualRefundPayout,
  type RawPaymentRecord,
} from '../lib/payments/reconciliation';

describe('Payments & Reconciliation Helpers', () => {
  it('does not count pending bank refunds as incoming transfers', () => {
    const createdAt = '2026-01-01T12:00:00.000Z';
    const incoming: RawPaymentRecord = {
      id: 'incoming',
      type: 'deposit',
      status: 'pending',
      method: 'bank_transfer',
      provider: 'bank_transfer',
      amountMinor: 200_000,
      reconciled: false,
      createdAt,
    };
    const result = computePaymentSummary({
      currentPayments: [
        incoming,
        { ...incoming, id: 'refund-due', type: 'refund', amountMinor: 80_000 },
      ],
      range: {
        from: '2026-01-01T00:00:00.000Z',
        to: '2026-01-02T00:00:00.000Z',
        label: 'Test range',
      },
    });
    assert.equal(result.pendingTransfersCount, 1);
    assert.equal(result.pendingTransfersMinor, 200_000);
    assert.equal(result.refundsMinor, 0);
  });

  it('1. Rejects a refund payout larger than what was paid or due', () => {
    const invalidExceedDue = validateManualRefundPayout({
      refundDueMinor: 50_000_00,
      payoutAmountMinor: 60_000_00, // exceeds 50,000
      reservationTotalPaidMinor: 100_000_00,
      reservationTotalRefundedMinor: 0,
    });
    assert.strictEqual(invalidExceedDue.ok, false);
    assert.match(
      invalidExceedDue.error!,
      /cannot exceed the refund amount due/,
    );

    const invalidExceedPaid = validateManualRefundPayout({
      refundDueMinor: 50_000_00,
      payoutAmountMinor: 40_000_00,
      reservationTotalPaidMinor: 50_000_00,
      reservationTotalRefundedMinor: 30_000_00, // only 20,000 unrefunded remaining!
    });
    assert.strictEqual(invalidExceedPaid.ok, false);
    assert.match(
      invalidExceedPaid.error!,
      /exceeds remaining un-refunded payments/,
    );

    const valid = validateManualRefundPayout({
      refundDueMinor: 50_000_00,
      payoutAmountMinor: 20_000_00,
      reservationTotalPaidMinor: 50_000_00,
      reservationTotalRefundedMinor: 30_000_00,
    });
    assert.strictEqual(valid.ok, true);
  });

  it('2. Enforces idempotency when webhook or payout processed twice with same idempotency key', () => {
    const recordedKeys = new Map<
      string,
      { paymentId: string; amountMinor: number }
    >();
    const idempotencyKey = 'idem-key-unique-12345';

    const firstCheck = checkPayoutIdempotency({
      idempotencyKey,
      recordedIdempotencyKeys: recordedKeys,
      paymentId: 'pay-001',
    });
    assert.strictEqual(firstCheck.isDuplicate, false);

    recordedKeys.set(idempotencyKey, {
      paymentId: 'pay-001',
      amountMinor: 25_000_00,
    });

    const secondCheck = checkPayoutIdempotency({
      idempotencyKey,
      recordedIdempotencyKeys: recordedKeys,
      paymentId: 'pay-001',
    });
    assert.strictEqual(secondCheck.isDuplicate, true);
    assert.strictEqual(secondCheck.previousRecord?.paymentId, 'pay-001');
    assert.strictEqual(secondCheck.previousRecord?.amountMinor, 25_000_00);
  });

  it('3. Reconciles payment and then allows owner to unreconcile with reason', () => {
    const originalPayment: RawPaymentRecord = {
      id: 'pay-cash-1',
      type: 'full',
      status: 'paid',
      method: 'cash',
      provider: 'cash',
      amountMinor: 80_000_00,
      reconciled: false,
      reconciledAt: null,
      reconciledBy: null,
      note: 'Verified in cash register',
      createdAt: new Date().toISOString(),
    };

    const reconciled = reconcilePayment({
      payment: originalPayment,
      staffUserId: 'staff-manager-1',
      note: 'Matched cash ledger #44',
    });
    assert.strictEqual(reconciled.reconciled, true);
    assert.strictEqual(reconciled.reconciledBy, 'staff-manager-1');
    assert.ok(reconciled.reconciledAt);
    assert.equal(reconciled.note, originalPayment.note);
    assert.match(reconciled.reconciliationNote!, /Matched cash ledger #44/);

    const managerUnreconcile = unreconcilePayment({
      payment: reconciled,
      actorRole: 'manager',
      reason: 'Discrepancy found',
    });
    assert.strictEqual(managerUnreconcile.ok, false);
    assert.match(managerUnreconcile.error!, /Only owners/);

    const ownerNoReason = unreconcilePayment({
      payment: reconciled,
      actorRole: 'owner',
      reason: 'bad',
    });
    assert.strictEqual(ownerNoReason.ok, false);

    const ownerSuccess = unreconcilePayment({
      payment: reconciled,
      actorRole: 'owner',
      reason: 'Physical receipt does not match register amount',
    });
    assert.strictEqual(ownerSuccess.ok, true);
    assert.strictEqual(ownerSuccess.updatedPayment?.reconciled, false);
    assert.strictEqual(ownerSuccess.updatedPayment?.reconciledAt, null);
    assert.strictEqual(ownerSuccess.updatedPayment?.reconciledBy, null);
    assert.equal(ownerSuccess.updatedPayment?.note, originalPayment.note);
    assert.equal(ownerSuccess.updatedPayment?.reconciliationNote, null);
  });
  it('skips unpaid, failed, already reviewed and self-recorded cash or POS items', () => {
    const p: RawPaymentRecord = {
      id: 'pending',
      type: 'full',
      status: 'pending',
      provider: 'bank_transfer',
      method: 'bank_transfer',
      amountMinor: 12345,
      reconciled: false,
      createdAt: new Date(),
    };
    for (const payment of [
      p,
      { ...p, status: 'failed' as const },
      { ...p, status: 'paid' as const, reconciled: true },
      {
        ...p,
        status: 'paid' as const,
        recordedBy: 'self',
        provider: 'cash' as const,
      },
      {
        ...p,
        status: 'paid' as const,
        recordedBy: 'self',
        provider: 'pos' as const,
      },
    ])
      assert.equal(reconcilePayment({ payment, staffUserId: 'self' }), payment);
  });
  it('counts both completed receipts and payouts in review without inflating revenue', () => {
    const p: RawPaymentRecord = {
      id: 'pos',
      type: 'full',
      status: 'paid',
      provider: 'pos',
      method: 'card',
      amountMinor: 12000,
      reconciled: false,
      createdAt: new Date(),
    };
    const result = computePaymentSummary({
      currentPayments: [
        p,
        {
          ...p,
          id: 'refund',
          provider: 'paystack',
          type: 'refund',
          amountMinor: 2000,
        },
      ],
      range: { from: '2026-12-01', to: '2026-12-02', label: 'test' },
    });
    assert.equal(result.awaitingReconciledCount, 2);
    assert.equal(result.awaitingReconciledMinor, 14000);
    assert.equal(result.netRevenueMinor, 10000);
  });
});
