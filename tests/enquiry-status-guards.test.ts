import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  EnquiryAnonymiseSchema,
  EnquiryBulkActionSchema,
  EnquiryListQuerySchema,
  EnquiryReplySchema,
  EnquiryUpdateSchema,
} from '../schemas/enquiries-admin.schema';
import type { EnquiryStatus } from '../types/enquiries-admin.types';

/**
 * Pure helper function replicating the domain rule for enquiry status transitions.
 */
function validateStatusTransition(
  currentStatus: EnquiryStatus,
  targetStatus: EnquiryStatus,
): { allowed: boolean; error?: string } {
  if (currentStatus === targetStatus) {
    return { allowed: true };
  }

  // Domain rule: Converted enquiries are permanently locked
  if (currentStatus === 'converted') {
    return {
      allowed: false,
      error:
        'A converted enquiry cannot be reopened or changed to another status.',
    };
  }

  // Spam enquiries cannot be directly converted without unmarking spam first
  if (currentStatus === 'spam' && targetStatus === 'converted') {
    return {
      allowed: false,
      error: 'Cannot convert an enquiry marked as spam.',
    };
  }

  // All other transitions:
  // new -> replied, closed, spam
  // replied -> closed, replied, spam
  // closed -> new, replied, spam (reopening allowed)
  return { allowed: true };
}

/**
 * Pure helper for overdue calculation:
 * Unanswered (status === 'new') for more than 24 hours and not spam.
 */
function checkIsOverdue(
  status: EnquiryStatus,
  isSpam: boolean,
  createdAt: Date,
  now: Date = new Date(),
): boolean {
  if (isSpam) return false;
  if (status !== 'new') return false;

  const diffMs = now.getTime() - createdAt.getTime();
  const twentyFourHoursMs = 24 * 60 * 60 * 1000;
  return diffMs > twentyFourHoursMs;
}

/**
 * Pure helper for duplicate enquiry detection (< 7 days window, matching email or phone).
 */
function checkIsDuplicate(
  original: {
    id: string;
    email: string;
    phone?: string | null;
    createdAt: Date;
  },
  candidate: {
    id: string;
    email: string;
    phone?: string | null;
    createdAt: Date;
  },
  windowDays = 7,
): boolean {
  if (original.id === candidate.id) return false;

  const timeDiffMs = Math.abs(
    original.createdAt.getTime() - candidate.createdAt.getTime(),
  );
  const maxDiffMs = windowDays * 24 * 60 * 60 * 1000;
  if (timeDiffMs > maxDiffMs) return false;

  const emailMatch =
    original.email.toLowerCase().trim() ===
    candidate.email.toLowerCase().trim();
  const phoneMatch = Boolean(
    original.phone &&
    candidate.phone &&
    original.phone.trim() === candidate.phone.trim(),
  );

  return emailMatch || phoneMatch;
}

describe('Enquiry Status Transitions & Validation Guards', () => {
  it('1. Allows legal transitions: new -> replied, replied -> closed, closed -> new', () => {
    assert.deepStrictEqual(validateStatusTransition('new', 'replied'), {
      allowed: true,
    });
    assert.deepStrictEqual(validateStatusTransition('replied', 'closed'), {
      allowed: true,
    });
    assert.deepStrictEqual(validateStatusTransition('closed', 'new'), {
      allowed: true,
    });
    assert.deepStrictEqual(validateStatusTransition('new', 'converted'), {
      allowed: true,
    });
  });

  it('2. Enforces converted status lock: a converted enquiry cannot be reopened or changed', () => {
    const res1 = validateStatusTransition('converted', 'new');
    assert.strictEqual(res1.allowed, false);
    assert.match(res1.error ?? '', /cannot be reopened/i);

    const res2 = validateStatusTransition('converted', 'closed');
    assert.strictEqual(res2.allowed, false);

    const res3 = validateStatusTransition('converted', 'replied');
    assert.strictEqual(res3.allowed, false);
  });

  it('3. Prevents converting an enquiry marked as spam', () => {
    const res = validateStatusTransition('spam', 'converted');
    assert.strictEqual(res.allowed, false);
    assert.match(res.error ?? '', /marked as spam/i);
  });

  it('4. Correctly computes Overdue marker for enquiries older than 24 hours', () => {
    const now = new Date('2026-11-01T12:00:00Z');

    // 25 hours ago -> Overdue
    const created25hAgo = new Date('2026-10-31T11:00:00Z');
    assert.strictEqual(
      checkIsOverdue('new', false, created25hAgo, now),
      true,
      'Should be overdue after 25h',
    );

    // 23 hours ago -> Not overdue
    const created23hAgo = new Date('2026-10-31T13:00:00Z');
    assert.strictEqual(
      checkIsOverdue('new', false, created23hAgo, now),
      false,
      'Should not be overdue within 23h',
    );

    // 48 hours ago but already replied -> Not overdue
    const created48hAgo = new Date('2026-10-30T12:00:00Z');
    assert.strictEqual(
      checkIsOverdue('replied', false, created48hAgo, now),
      false,
      'Replied enquiry must not be overdue',
    );

    // 48 hours ago but closed -> Not overdue
    assert.strictEqual(
      checkIsOverdue('closed', false, created48hAgo, now),
      false,
      'Closed enquiry must not be overdue',
    );

    // 48 hours ago but marked spam -> Not overdue
    assert.strictEqual(
      checkIsOverdue('new', true, created48hAgo, now),
      false,
      'Spam enquiry must not be marked overdue',
    );
  });

  it('5. Correctly detects duplicate enquiries within 7-day window matching email or phone', () => {
    const baseDate = new Date('2026-11-05T10:00:00Z');
    const original = {
      id: 'enq-1',
      email: 'guest@example.com',
      phone: '+2348012345678',
      createdAt: baseDate,
    };

    // Candidate 1: Same email, 2 days later -> Duplicate
    const candidate1 = {
      id: 'enq-2',
      email: 'guest@example.com',
      phone: null,
      createdAt: new Date('2026-11-07T10:00:00Z'),
    };
    assert.strictEqual(checkIsDuplicate(original, candidate1), true);

    // Candidate 2: Same phone, different email, 4 days earlier -> Duplicate
    const candidate2 = {
      id: 'enq-3',
      email: 'different@example.com',
      phone: '+2348012345678',
      createdAt: new Date('2026-11-01T10:00:00Z'),
    };
    assert.strictEqual(checkIsDuplicate(original, candidate2), true);

    // Candidate 3: Same email, but 9 days earlier (> 7 days) -> Not a duplicate
    const candidate3 = {
      id: 'enq-4',
      email: 'guest@example.com',
      phone: null,
      createdAt: new Date('2026-10-25T10:00:00Z'),
    };
    assert.strictEqual(checkIsDuplicate(original, candidate3), false);

    // Candidate 4: Different email and different phone -> Not a duplicate
    const candidate4 = {
      id: 'enq-5',
      email: 'another@example.com',
      phone: '+2348099999999',
      createdAt: new Date('2026-11-06T10:00:00Z'),
    };
    assert.strictEqual(checkIsDuplicate(original, candidate4), false);

    // Candidate 5: Compares against self -> Must be false
    assert.strictEqual(checkIsDuplicate(original, original), false);
  });

  it('6. Validates EnquiryUpdateSchema requires version timestamp for optimistic locking', () => {
    // Valid input
    const valid = EnquiryUpdateSchema.safeParse({
      status: 'closed',
      version: '2026-10-30T12:00:00.000Z',
    });
    assert.strictEqual(valid.success, true);

    // Missing version -> Fails
    const missingVersion = EnquiryUpdateSchema.safeParse({
      status: 'closed',
    });
    assert.strictEqual(missingVersion.success, false);
  });

  it('7. Validates EnquiryBulkActionSchema requires at least one ID and valid action', () => {
    const valid = EnquiryBulkActionSchema.safeParse({
      action: 'close',
      ids: ['a0000000-0000-4000-a000-000000000001'],
    });
    assert.strictEqual(valid.success, true);

    const emptyIds = EnquiryBulkActionSchema.safeParse({
      action: 'close',
      ids: [],
    });
    assert.strictEqual(emptyIds.success, false);

    const invalidAction = EnquiryBulkActionSchema.safeParse({
      action: 'delete_all',
      ids: ['a0000000-0000-4000-a000-000000000001'],
    });
    assert.strictEqual(invalidAction.success, false);
  });

  it('8. Validates EnquiryReplySchema enforces message length and idempotency key', () => {
    const valid = EnquiryReplySchema.safeParse({
      channel: 'email',
      body: 'Thank you for your enquiry. We look forward to hosting you.',
      idempotencyKey: 'idem-12345',
    });
    assert.strictEqual(valid.success, true);

    const emptyBody = EnquiryReplySchema.safeParse({
      channel: 'email',
      body: '',
      idempotencyKey: 'idem-12345',
    });
    assert.strictEqual(emptyBody.success, false);

    const missingKey = EnquiryReplySchema.safeParse({
      channel: 'email',
      body: 'Hello',
    });
    assert.strictEqual(missingKey.success, false);
  });

  it('9. Validates EnquiryAnonymiseSchema requires reason and version', () => {
    const valid = EnquiryAnonymiseSchema.safeParse({
      reason: 'Guest GDPR Right to be Forgotten request',
      version: '2026-10-30T10:00:00.000Z',
    });
    assert.strictEqual(valid.success, true);

    const shortReason = EnquiryAnonymiseSchema.safeParse({
      reason: 'x',
      version: '2026-10-30T10:00:00.000Z',
    });
    assert.strictEqual(shortReason.success, false);
  });

  it('10. Validates EnquiryListQuerySchema parses overdue, pagination, and date parameters safely', () => {
    const parsed = EnquiryListQuerySchema.parse({
      tab: 'new',
      overdue: 'true',
      page: '2',
      pageSize: '50',
      from: '2026-10-01',
      to: '2026-10-31',
    });

    assert.strictEqual(parsed.tab, 'new');
    assert.strictEqual(parsed.overdue, true);
    assert.strictEqual(parsed.page, 2);
    assert.strictEqual(parsed.pageSize, 50);
    assert.strictEqual(parsed.from, '2026-10-01');
    assert.strictEqual(parsed.to, '2026-10-31');
  });
});
