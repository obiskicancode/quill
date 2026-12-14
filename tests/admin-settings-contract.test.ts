import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { appendLinkParams, bookingHref } from '@/lib/booking/links';
import { getAnalyticsTrackers } from '@/lib/settings/analytics';

import type { HotelSettings } from '../db/types';
import {
  cancellationSettingsFields,
  contactSettingsFields,
  generalSettingsFields,
  paymentSettingsFields,
  pricingSettingsFields,
  trackingSettingsFields,
} from '../lib/settings/update-fields';
import { SitePageUpdateSchema } from '../schemas/content-admin.schema';
import { EnquiryListQuerySchema } from '../schemas/enquiries-admin.schema';
import {
  CancellationSettingsSchema,
  ContactSettingsSchema,
  GeneralSettingsFormSchema,
  GeneralSettingsSchema,
  PaymentsSettingsSchema,
  PricingSettingsSchema,
  TrackingSettingsSchema,
} from '../schemas/settings-admin.schema';

const current = {
  siteConfig: { intro: { heading: 'Keep me' }, nav: [{ href: '/rooms' }] },
  analytics: { marketingEnabled: true },
  manageSettings: { discountPercent: 10, paymentMode: 'full' },
  policySettings: { houseRules: { visitorsNote: 'Keep this too' } },
} as unknown as HotelSettings;

describe('Admin settings contracts', () => {
  it('normalizes a typed year and saves a cleared year as null', () => {
    const settings = { displayName: 'Quill Apartments' };
    for (const [input, expected] of [
      ['2024', 2024],
      [' 2024 ', 2024],
      [2024, 2024],
      ['', null],
      [null, null],
      [undefined, undefined],
    ] as const) {
      const data = { ...settings, yearEstablished: input };
      const form = GeneralSettingsFormSchema.parse({ settings: data });
      assert.equal(form.yearEstablished, expected);
      assert.equal(GeneralSettingsSchema.parse(data).yearEstablished, expected);
    }
    for (const yearEstablished of ['not a year', '2024.5', '1899', '3000']) {
      const result = GeneralSettingsFormSchema.safeParse({
        settings: { ...settings, yearEstablished },
      });
      assert.equal(result.success, false);
      assert.deepEqual(result.error?.issues[0]?.path, [
        'settings',
        'yearEstablished',
      ]);
    }
  });

  it('saves menus, reviews, and the booking destination without replacing unrelated site settings', () => {
    const publicSite = {
      bookingHref: 'https://booking.example.com/reserve?channel=direct#dates',
      nav: [{ label: 'Suites', href: '/rooms' }],
      policies: [],
      trust: [{ id: 'reviews', label: 'Google reviews', enabled: true }],
      reviews: { rating: 4.8, count: 32 },
    };
    const settings = {
      displayName: 'Quill Apartments',
      publicSite,
      heroTitle: 'Existing homepage heading',
      heroImageUrl: '/images/pages/contact-hero.webp',
    };
    const input = GeneralSettingsFormSchema.parse({ settings });
    const update = generalSettingsFields(input, current);
    assert.deepEqual(update.siteConfig, {
      ...(current.siteConfig as object),
      ...publicSite,
    });
    assert.equal(Object.hasOwn(update, 'heroTitle'), false);
    assert.equal(Object.hasOwn(update, 'heroImageUrl'), false);
    assert.equal(
      GeneralSettingsSchema.parse(settings).heroTitle,
      settings.heroTitle,
    );
    for (const bookingHref of [
      'javascript:alert(1)',
      '//booking.example.com',
      'https:booking.example.com',
      'https://user@booking.example.com',
    ]) {
      assert.equal(
        GeneralSettingsSchema.safeParse({
          displayName: 'Quill',
          publicSite: { ...publicSite, bookingHref },
        }).success,
        false,
      );
    }
    assert.equal(
      bookingHref(publicSite.bookingHref, 'suite', {
        checkIn: null,
        checkOut: null,
        adults: 2,
        children: 0,
        extraBed: false,
      }),
      'https://booking.example.com/reserve?channel=direct&adults=2&children=0&room=suite#dates',
    );
    assert.equal(
      appendLinkParams(
        '/checkout?room=old#book',
        new URLSearchParams({ room: 'suite' }),
      ),
      '/checkout?room=suite#book',
    );
  });

  it('saves full, deposit and pay-at-hotel modes without inventing a deposit or enabling unchecked card payments', () => {
    for (const paymentMode of ['full', 'deposit', 'pay_at_hotel'] as const) {
      const input = PaymentsSettingsSchema.parse({
        paymentMode,
        depositBps: paymentMode === 'deposit' ? 3000 : 0,
        acceptedMethods: ['bank_transfer', 'pay_at_hotel'],
      });
      const fields = paymentSettingsFields(input, current);
      assert.equal(fields.allowOnlinePayment, false);
      assert.equal(fields.depositBps, paymentMode === 'deposit' ? 3000 : 0);
      assert.deepEqual(fields.manageSettings, {
        discountPercent: 10,
        paymentMode,
      });
    }
    assert.equal(
      PaymentsSettingsSchema.safeParse({
        paymentMode: 'deposit',
        depositBps: 0,
        acceptedMethods: ['card'],
      }).success,
      false,
    );
  });

  it('preserves navigation, checkout discounts and consent when saving unrelated settings', () => {
    const pricing = pricingSettingsFields(
      PricingSettingsSchema.parse({
        taxBps: 750,
        serviceChargeBps: 500,
        otherLevyLabel: 'City levy',
        otherLevyMinor: 150050,
      }),
      current,
    );
    assert.deepEqual(pricing.siteConfig, {
      ...(current.siteConfig as object),
      secondaryCurrency: undefined,
      secondaryExchangeRate: undefined,
    });
    assert.deepEqual(pricing.manageSettings, {
      ...(current.manageSettings as object),
      levyLabel: 'City levy',
      levyMinor: 150050,
      levyPercent: 0,
    });
    const tracking = trackingSettingsFields(
      TrackingSettingsSchema.parse({
        googleAnalyticsId: 'G-ABC123',
        targetLanguages: ['en', 'fr'],
      }),
      current,
    );
    assert.deepEqual(tracking.siteConfig, {
      ...(current.siteConfig as object),
      targetLanguages: ['en', 'fr'],
    });
    assert.deepEqual(tracking.analytics, {
      marketingEnabled: true,
      provider: 'ga4',
      measurementId: 'G-ABC123',
      googleAnalyticsId: 'G-ABC123',
      metaPixelId: null,
    });
  });

  it('enables Meta Pixel on its own and alongside GA4', () => {
    const current = { analytics: { marketingEnabled: true } } as HotelSettings;
    const metaOnly = trackingSettingsFields(
      {
        googleAnalyticsId: null,
        metaPixelId: '123456789',
        targetLanguages: ['en'],
      },
      current,
    );
    const both = trackingSettingsFields(
      {
        googleAnalyticsId: 'G-ABC123',
        metaPixelId: '123456789',
        targetLanguages: ['en'],
      },
      current,
    );
    assert.deepEqual(
      getAnalyticsTrackers(
        metaOnly.analytics as Parameters<typeof getAnalyticsTrackers>[0],
      ),
      {
        google: null,
        meta: '123456789',
        plausible: null,
      },
    );
    assert.deepEqual(
      getAnalyticsTrackers(
        both.analytics as Parameters<typeof getAnalyticsTrackers>[0],
      ),
      {
        google: 'G-ABC123',
        meta: '123456789',
        plausible: null,
      },
    );
  });

  it('updates canonical cancellation facts and preserves independent house rules', () => {
    const result = cancellationSettingsFields(
      CancellationSettingsSchema.parse({
        cancellationPolicyType: 'custom',
        freeCancellationHours: 72,
        refundBpsAfterWindow: 2500,
      }),
      current,
    );
    assert.equal(result.guestCancelCutoffHours, 72);
    assert.deepEqual(result.afterDeadlineRule, {
      kind: 'refund_percent',
      percent: 25,
    });
    const policy = result.policySettings as {
      cancellation: { refundPercentAfterWindow: number };
      houseRules: unknown;
    };
    assert.equal(policy.cancellation.refundPercentAfterWindow, 25);
    assert.deepEqual(policy.houseRules, { visitorsNote: 'Keep this too' });
  });

  it('writes numeric coordinates using the database numeric representation', () => {
    const fields = contactSettingsFields(
      ContactSettingsSchema.parse({
        address: '1 Main Street',
        city: 'Lagos',
        latitude: 6.5,
        longitude: 3.4,
        publicPhones: ['+2348012345678'],
        whatsappNumber: '+2348012345678',
        publicEmail: 'hotel@example.com',
        contactFormRecipient: 'desk@example.com',
      }),
    );
    assert.equal(fields.latitude, '6.5');
    assert.equal(fields.longitude, '3.4');
  });

  it('accepts uploaded OG paths and rejects executable image URLs', () => {
    const page = {
      title: 'About',
      bodyMarkdown: '',
      status: 'published',
      expectedVersion: '2026-12-02T12:00:00.000Z',
    };
    assert.equal(
      SitePageUpdateSchema.safeParse({
        ...page,
        ogImageUrl: '/uploads/gallery/example.webp',
      }).success,
      true,
    );
    assert.equal(
      SitePageUpdateSchema.safeParse({
        ...page,
        ogImageUrl: 'javascript:alert(1)',
      }).success,
      false,
    );
    assert.equal(
      SitePageUpdateSchema.safeParse({ ...page, expectedVersion: 'invalid' })
        .success,
      false,
    );
  });

  it('validates inbox enum filters and real dates before they reach PostgreSQL', () => {
    assert.equal(
      EnquiryListQuerySchema.safeParse({
        type: ['booking_enquiry', 'group_booking'],
      }).success,
      true,
    );
    assert.equal(
      EnquiryListQuerySchema.safeParse({ type: ['booking'] }).success,
      false,
    );
    assert.equal(
      EnquiryListQuerySchema.safeParse({ from: '2026-02-30' }).success,
      false,
    );
    assert.equal(
      EnquiryListQuerySchema.safeParse({ assignedTo: 'invalid' }).success,
      false,
    );
  });
});

it('partial account and social-link updates do not inject create-time defaults', async () => {
  const { BankAccountUpdateSchema, SocialLinkUpdateSchema } =
    await import('../schemas/settings-admin.schema');
  assert.deepEqual(
    BankAccountUpdateSchema.parse({ accountName: 'Updated account' }),
    {
      accountName: 'Updated account',
    },
  );
  assert.deepEqual(BankAccountUpdateSchema.parse({ isActive: false }), {
    isActive: false,
  });
  assert.deepEqual(
    SocialLinkUpdateSchema.parse({ url: 'https://example.com/new' }),
    {
      url: 'https://example.com/new',
    },
  );
});

it('new cancellation rules refund the configured percentage of a deposit while preserving historical retention rules', async () => {
  const { calculateRefund } = await import('../lib/manage/refund');
  const input = {
    policy: {
      cancellation: {
        nonRefundable: false,
        freeCancellationUntil: null,
        note: '',
      },
      afterDeadline: { kind: 'refund_percent' as const, percent: 25 },
    },
    mode: 'deposit' as const,
    method: 'online' as const,
    paidMinor: 3000000,
    totalMinor: 10000000,
    firstNightMinor: 5000000,
    clock: { today: '2026-12-02', minutes: 720 },
    timelines: { original: '5 days', manual: '5 days' },
  };
  assert.equal(calculateRefund(input).refundMinor, 750000);
  assert.equal(
    calculateRefund({
      ...input,
      policy: { ...input.policy, afterDeadline: { kind: 'first_night' } },
    }).refundMinor,
    0,
  );
});

it('writes audit and notification rows through the transaction supplied by the caller', async () => {
  const [{ recordAuditLog }, { createNotificationLog }] = await Promise.all([
    import('../lib/db/repositories/audit.repo'),
    import('../lib/db/repositories/notifications.repo'),
  ]);
  const inserted: Record<string, unknown>[] = [];
  const executor = {
    insert: () => ({
      values: (row: Record<string, unknown>) => ({
        returning: async () => {
          inserted.push(row);
          return [{ id: 'transaction-row', ...row }];
        },
      }),
    }),
  } as unknown as Pick<typeof import('../db').db, 'insert'>;
  await recordAuditLog(
    { entity: 'bank_account', entityId: 'account', action: 'updated' },
    executor,
  );
  await createNotificationLog(
    { channel: 'email', recipient: 'owner@example.com', status: 'queued' },
    executor,
  );
  assert.equal(inserted.length, 2);
  assert.equal(inserted[0].action, 'updated');
  assert.equal(inserted[1].status, 'queued');
});
