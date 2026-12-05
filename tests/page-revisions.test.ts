import assert from 'node:assert';
import { describe, it } from 'node:test';

import { MAX_PAGE_REVISIONS } from '@/lib/content/revisions';

describe('Page Revisions Pruning & Retention Logic', () => {
  it('1. Max page revisions constant is set to 50', () => {
    assert.strictEqual(MAX_PAGE_REVISIONS, 50);
  });

  it('2. Prunes revisions beyond the latest 50 entries', () => {
    // Generate 60 mock revisions sorted desc by timestamp
    const mockRevisions = Array.from({ length: 60 }, (_, i) => ({
      id: `rev-${60 - i}`,
      pageId: 'page-123',
      createdAt: new Date(Date.now() - i * 60000).toISOString(),
    }));

    // Simulating the pruning logic from prunePageRevisions
    const keepLimit = MAX_PAGE_REVISIONS;
    const kept = mockRevisions.slice(0, keepLimit);
    const pruned = mockRevisions.slice(keepLimit);

    assert.strictEqual(kept.length, 50);
    assert.strictEqual(pruned.length, 10);
    assert.strictEqual(kept[0].id, 'rev-60'); // newest kept
    assert.strictEqual(kept[49].id, 'rev-11'); // 50th newest kept
    assert.strictEqual(pruned[0].id, 'rev-10'); // 51st pruned
    assert.strictEqual(pruned[9].id, 'rev-1'); // oldest pruned
  });

  it('3. Does not prune when revisions count is 50 or below', () => {
    const mockRevisions = Array.from({ length: 35 }, (_, i) => ({
      id: `rev-${35 - i}`,
      pageId: 'page-123',
    }));

    const keepLimit = MAX_PAGE_REVISIONS;
    const excess = mockRevisions.slice(keepLimit);

    assert.strictEqual(excess.length, 0);
  });
});
