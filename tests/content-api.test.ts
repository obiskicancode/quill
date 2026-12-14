import assert from 'node:assert';
import { describe, it } from 'node:test';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  FacilitySchema,
  GalleryBulkSchema,
  GalleryUpdateSchema,
  HomeStructuredContentSchema,
  PageEditorFormSchema,
  SitePageUpdateSchema,
  TeamMemberSchema,
  TestimonialSchema,
} from '@/schemas/content-admin.schema';

describe('Content Admin Zod Validation Schemas', () => {
  it('1. FacilitySchema rejects active/published facility with photo but missing alt text', () => {
    const invalid = {
      name: 'Rooftop Pool',
      imageUrl: '/uploads/gallery/pool.webp',
      imageAlt: '',
      isActive: true,
    };
    const res = FacilitySchema.safeParse(invalid);
    assert.strictEqual(res.success, false);
    if (!res.success) {
      assert.ok(
        res.error.issues.some(
          (i) =>
            i.path.join('.') === 'imageAlt' &&
            i.message === ERROR_MESSAGES.FACILITY_ALT_REQUIRED,
        ),
      );
    }
  });

  it('2. FacilitySchema passes when alt text is provided for active facility', () => {
    const valid = {
      name: 'Rooftop Pool',
      imageUrl: '/uploads/gallery/pool.webp',
      imageAlt: 'Heated outdoor swimming pool on the terrace',
      isActive: true,
    };
    const res = FacilitySchema.safeParse(valid);
    assert.strictEqual(res.success, true);
  });

  it('3. GalleryUpdateSchema rejects publishing a photo without alt text', () => {
    const invalid = {
      category: 'rooms',
      altText: '   ',
      isActive: true,
    };
    const res = GalleryUpdateSchema.safeParse(invalid);
    assert.strictEqual(res.success, false);
  });

  it('4. TestimonialSchema rejects quotes longer than 600 characters', () => {
    const invalid = {
      guestName: 'John Doe',
      quote: 'A'.repeat(601),
      isActive: true,
    };
    const res = TestimonialSchema.safeParse(invalid);
    assert.strictEqual(res.success, false);
  });

  it('5. TeamMemberSchema rejects bios longer than 500 characters', () => {
    const invalid = {
      name: 'Jane Smith',
      bio: 'B'.repeat(501),
      isActive: true,
    };
    const res = TeamMemberSchema.safeParse(invalid);
    assert.strictEqual(res.success, false);
  });

  it('6. SitePageUpdateSchema validates status and body length', () => {
    const valid = {
      title: 'About Quill Apartments',
      expectedVersion: '2026-12-02T12:00:00.000Z',
      status: 'published',
      bodyMarkdown: '## Our Story\n\nWelcome to Quill Apartments.',
    };
    const res = SitePageUpdateSchema.safeParse(valid);
    assert.strictEqual(res.success, true);
    assert.strictEqual(
      SitePageUpdateSchema.safeParse({ ...valid, status: 'invalid' }).success,
      false,
    );
    assert.strictEqual(
      SitePageUpdateSchema.safeParse({
        ...valid,
        bodyMarkdown: 'x'.repeat(50001),
      }).success,
      false,
    );
  });

  it('keeps homepage overrides through both editor and API validation', () => {
    const settings = {
      heroHeading: 'Welcome',
      heroText: '',
      hideHeroImage: true,
      showBody: true,
      hiddenSections: ['gallery', 'reviews'],
      roomsHeading: 'Stay with us',
      roomsIntro: '',
      ctaText: 'Check rates for your dates',
    };
    const form = PageEditorFormSchema.parse({
      title: 'Home',
      status: 'published',
      bodyMarkdown: '## Welcome',
      structured: settings,
    });
    assert.deepEqual(HomeStructuredContentSchema.parse(form.structured), {
      ...settings,
      whyChooseUs: [],
    });
    assert.ok(
      HomeStructuredContentSchema.safeParse({ introHeading: 'Welcome' })
        .success,
    );
    assert.equal(
      HomeStructuredContentSchema.safeParse({ hiddenSections: ['checkout'] })
        .success,
      false,
    );
  });

  it('7. GalleryBulkSchema validates actions and minimum selection', () => {
    const emptySelection = {
      ids: [],
      action: 'publish',
    };
    const resEmpty = GalleryBulkSchema.safeParse(emptySelection);
    assert.strictEqual(resEmpty.success, false);

    const valid = {
      ids: ['123e4567-e89b-12d3-a456-426614174000'],
      action: 'publish',
    };
    const resValid = GalleryBulkSchema.safeParse(valid);
    assert.strictEqual(resValid.success, true);
  });
});
