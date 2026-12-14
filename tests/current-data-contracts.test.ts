import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { HotelSettings, SitePage } from '../db/types';
import {
  mapHotelSettings,
  mapPolicyPage,
  mapPolicySettings,
  mapPublicSite,
  mapSitePage,
} from '../lib/db/mappers/content.mapper';
import { mapRoomHotelSettings } from '../lib/db/mappers/rooms.mapper';
import { normalizeTopic } from '../schemas/content.schema';
import { AfterDeadlineRuleSchema } from '../schemas/settings-admin.schema';

test('public pages use current columns and structured editor content', () => {
  const row = {
    slug: 'about',
    title: 'About',
    intro: null,
    heroImageUrl: null,
    heroImageAlt: null,
    ogImageUrl: null,
    updatedAt: new Date(),
    content: {
      body: [{ type: 'p', text: 'Current body' }],
      structured: {
        valueCards: [],
        supportingImages: [
          { url: '/images/current.webp', alt: 'Current photo' },
        ],
      },
      page: {
        intro: 'Superseded intro',
        body: [{ type: 'p', text: 'Superseded body' }],
        heroImage: { src: '/images/superseded.webp' },
      },
    },
  } as unknown as SitePage;
  const page = mapSitePage(row);
  assert.equal(page.intro, '');
  assert.equal(page.heroImage.src, '');
  assert.deepEqual(page.body, [{ type: 'p', text: 'Current body' }]);
  assert.deepEqual(page.content.images, [
    { src: '/images/current.webp', alt: 'Current photo' },
  ]);
  const policy = mapPolicyPage({
    ...row,
    slug: 'terms',
    template: 'policy',
    status: 'draft',
  });
  assert.equal(policy?.summary, '');
  assert.deepEqual(policy?.body, page.body);
});

test('removed site assets do not reappear from a previous site snapshot', () => {
  const row = {
    displayName: 'Current hotel',
    publicPhones: [],
    address: 'Main Street',
    city: 'Lagos',
    country: 'NG',
    logoUrl: null,
    heroImageUrl: null,
    heroTitle: null,
    heroSubtitle: null,
    description: null,
    siteConfig: {
      logo: { src: '/images/superseded-logo.webp', alt: 'Old logo' },
      hero: {
        headline: 'Superseded',
        image: { src: '/images/superseded-hero.webp' },
      },
      description: 'Superseded description',
    },
  } as unknown as HotelSettings;
  const site = mapPublicSite(
    row,
    mapHotelSettings(row, []),
    'https://example.test',
  );
  assert.equal(site.logo, null);
  assert.equal(site.hero.image.src, '');
  assert.equal(site.hero.headline, '');
  assert.equal(site.description, '');
});

test('policy configuration is required and current smoking values reach room displays', () => {
  assert.throws(
    () => mapPolicySettings({ policySettings: null } as HotelSettings),
    /not configured/,
  );
  for (const [smokingPolicy, expected] of [
    ['non_smoking', 'Smoking is not allowed in rooms.'],
    ['designated_areas', 'Smoking is allowed only in designated areas.'],
    ['permitted', 'Smoking is allowed.'],
  ]) {
    assert.equal(
      mapRoomHotelSettings({ smokingPolicy } as HotelSettings, [])
        .smokingPolicy,
      expected,
    );
  }
});

test('enquiry links accept canonical topics without short-name aliases', () => {
  assert.equal(normalizeTopic('group_booking'), 'group_booking');
  assert.equal(normalizeTopic('booking_enquiry'), 'booking_enquiry');
  assert.equal(normalizeTopic('group'), 'general');
  assert.equal(normalizeTopic('booking'), 'general');
});

test('cancellation settings reject removed percentage formats', () => {
  assert.equal(
    AfterDeadlineRuleSchema.safeParse({ kind: 'percent', value: 50 }).success,
    false,
  );
  assert.equal(
    AfterDeadlineRuleSchema.safeParse({ kind: 'percent', percent: 50 }).success,
    false,
  );
  assert.deepEqual(
    AfterDeadlineRuleSchema.parse({ kind: 'refund_percent', percent: 50 }),
    {
      kind: 'refund_percent',
      percent: 50,
    },
  );
});
