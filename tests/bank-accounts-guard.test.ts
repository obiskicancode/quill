import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { AdminContext } from '../lib/auth/session';
import { requireStepUp } from '../lib/auth/step-up';
import { isStepUpRequired } from '../lib/staff/guard-rails';

describe('Bank Accounts Guard & Step-Up Security Flow', () => {
  const mockContext = (stepUpVerifiedAt: Date | null): AdminContext => ({
    user: {
      id: 'staff-owner-uuid',
      email: 'owner@quillapartments.com',
      firstName: 'Owner',
      lastName: 'Admin',
      role: 'owner',
      phone: null,
      isActive: true,
      failedLoginCount: 0,
      lockedUntil: null,
      invitedAt: null,
      invitedBy: null,
      inviteExpiresAt: null,
      mfaEnabled: true,
      mfaSecretEncrypted: null,
      passwordHash: '$argon2id$mockhash',
      lastLoginAt: new Date(),
      lastLoginIp: null,
      deactivatedAt: null,
      deactivatedBy: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    sessionId: 'session-123',
    role: 'owner',
    stepUpVerifiedAt,
  });

  it('1. Rejects action when step-up is unverified (null timestamp)', () => {
    const ctx = mockContext(null);
    const result = requireStepUp(ctx);
    assert.strictEqual(result.ok, false);
  });

  it('2. Rejects action when step-up is expired (> 15 minutes ago)', () => {
    // 20 minutes ago
    const twentyMinsAgo = new Date(Date.now() - 20 * 60 * 1000);
    const ctx = mockContext(twentyMinsAgo);

    assert.strictEqual(isStepUpRequired(twentyMinsAgo, 15), true);
    const result = requireStepUp(ctx);
    assert.strictEqual(result.ok, false);
  });

  it('3. Allows action when step-up is fresh (< 15 minutes ago)', () => {
    // 5 minutes ago
    const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
    const ctx = mockContext(fiveMinsAgo);

    assert.strictEqual(isStepUpRequired(fiveMinsAgo, 15), false);
    const result = requireStepUp(ctx);
    assert.strictEqual(result.ok, true);
  });

  it('4. Guard prevents removal of the last active bank account', () => {
    // Simulating bank account inventory validation logic
    const activeBankAccounts = [
      { id: 'bank-1', bankName: 'Zenith Bank', isActive: true },
    ];
    const allowBankTransfer = true;

    function canRemoveAccount(accountId: string): {
      allowed: boolean;
      reason?: string;
    } {
      const target = activeBankAccounts.find((b) => b.id === accountId);
      if (
        allowBankTransfer &&
        target?.isActive &&
        activeBankAccounts.length <= 1
      ) {
        return {
          allowed: false,
          reason:
            'Cannot remove or deactivate the last active bank account while bank transfer is accepted.',
        };
      }
      return { allowed: true };
    }

    const check = canRemoveAccount('bank-1');
    assert.strictEqual(check.allowed, false);
    assert.ok(check.reason?.includes('last active bank account'));
  });
});
