import assert from 'node:assert';
import { describe, it } from 'node:test';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { checkPageUnpublishDependencies } from '@/lib/content/delete-dependencies';
import { slugify, validateFacilitySlugLock } from '@/lib/content/slug';

describe('Content Delete & Unpublish Dependencies', () => {
  it('1. Allows unpublishing the Home page', () => {
    const res = checkPageUnpublishDependencies('home');
    assert.strictEqual(res.canUnpublish, true);
  });

  it('2. Blocks unpublishing Terms & Conditions required by checkout and footer', () => {
    const res = checkPageUnpublishDependencies('terms');
    assert.strictEqual(res.canUnpublish, false);
    assert.strictEqual(res.reason, ERROR_MESSAGES.LEGAL_PAGE_REQUIRED);
  });

  it('3. Blocks unpublishing Privacy Policy required by NDPA and contact form', () => {
    const res = checkPageUnpublishDependencies('privacy');
    assert.strictEqual(res.canUnpublish, false);
    assert.strictEqual(res.reason, ERROR_MESSAGES.LEGAL_PAGE_REQUIRED);
  });

  it('4. Blocks unpublishing Cancellation Policy and House Rules', () => {
    const resCancel = checkPageUnpublishDependencies('cancellation-policy');
    assert.strictEqual(resCancel.canUnpublish, false);

    const resRules = checkPageUnpublishDependencies('house-rules');
    assert.strictEqual(resRules.canUnpublish, false);
  });

  it('5. Allows unpublishing non-critical pages like About page', () => {
    const res = checkPageUnpublishDependencies('about');
    assert.strictEqual(res.canUnpublish, true);
    assert.strictEqual(res.reason, undefined);
  });
});

describe('Slug Helper & Facility Lock Guard', () => {
  it('1. Converts names into clean, lowercase, hyphenated URL slugs', () => {
    assert.strictEqual(slugify('Swimming Pool & Spa'), 'swimming-pool-spa');
    assert.strictEqual(slugify('Café & Dining Lounge'), 'cafe-dining-lounge');
    assert.strictEqual(
      slugify('   Executive   Boardroom   '),
      'executive-boardroom',
    );
    assert.strictEqual(slugify('24/7 Fitness Center!'), '247-fitness-center');
  });

  it('2. Allows slug change when facility is draft/unpublished', () => {
    const check = validateFacilitySlugLock({
      isPublished: false,
      currentSlug: 'old-slug',
      newSlug: 'new-slug',
    });
    assert.strictEqual(check.allowed, true);
  });

  it('3. Blocks slug change on published facility without explicit confirmation', () => {
    const check = validateFacilitySlugLock({
      isPublished: true,
      currentSlug: 'live-pool-slug',
      newSlug: 'modified-pool-slug',
      confirmSlugChange: false,
    });
    assert.strictEqual(check.allowed, false);
    assert.ok(check.reason?.includes('already published'));
  });

  it('4. Allows slug change on published facility when user explicitly confirms', () => {
    const check = validateFacilitySlugLock({
      isPublished: true,
      currentSlug: 'live-pool-slug',
      newSlug: 'modified-pool-slug',
      confirmSlugChange: true,
    });
    assert.strictEqual(check.allowed, true);
  });
});
