import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { apiClient } from '../app/api/axiosInstance';
import { ServiceError } from '../app/api/services/base.service';
import { settingsService } from '../app/api/services/settings.service';
import { queryKeys } from '../hooks/services/query-keys';
import {
  AttractionFormSchema,
  FacilityFormSchema,
  PageEditorFormSchema,
  TeamFormSchema,
} from '../schemas/content-admin.schema';
import {
  EnquiryNoteFormSchema,
  EnquiryReplyFormSchema,
} from '../schemas/enquiries-admin.schema';
import {
  ContactSettingsFormSchema,
  notificationTemplateFormSchema,
  PaymentsSettingsFormSchema,
  paymentsSettingsFormSchema,
  PricingSettingsFormSchema,
  TrackingSettingsFormSchema,
} from '../schemas/settings-admin.schema';

const attraction = {
  name: 'Nature reserve',
  distance: '',
  description: '',
  imageUrl: '',
  imageAlt: '',
  isActive: false,
  sortOrder: 7,
};
const payment = {
  paymentMode: 'deposit',
  depositPercent: 30,
  allowCard: false,
  allowTransfer: true,
  allowPayAtHotel: false,
  onlineProvider: 'paystack',
  confirmationMode: 'instant',
  holdMinutes: 15,
} as const;

describe('Form and service migration contracts', () => {
  it('preserves nullable content fields, ordering, and inactive records', () => {
    const result = AttractionFormSchema.parse(attraction);
    assert.equal(result.distance, null);
    assert.equal(result.imageUrl, null);
    assert.equal(result.isActive, false);
    assert.equal(result.sortOrder, 7);
    const team = TeamFormSchema.safeParse({
      name: 'Manager',
      role: '',
      bio: '',
      email: '',
      phone: '',
      imageUrl: '/portrait.webp',
      imageAlt: '',
    });
    assert.equal(team.success, false);
    if (!team.success)
      assert.ok(
        team.error.issues.some((issue) => issue.path[0] === 'imageAlt'),
      );
    const facility = FacilityFormSchema.safeParse({
      name: 'Pool',
      slug: 'pool',
      description: '',
      openingHours: '',
      pricing: 'free',
      priceNote: '',
      capacity: '',
      ctaLabel: '',
      ctaTopic: 'none',
      imageUrl: '/pool.webp',
      imageAlt: '',
      isActive: true,
    });
    assert.equal(facility.success, false);
  });

  it('preserves currency units and reports API validation failures at UI fields', () => {
    const values = {
      taxPercent: 7.5,
      serviceChargePercent: 5,
      priceIncludesTax: false,
      secondaryCurrency: 'none',
      secondaryRate: '',
      otherLevyLabel: 'Levy',
      otherLevyNaira: '1,500.50',
    };
    const result = PricingSettingsFormSchema.parse(values);
    assert.equal(result.taxBps, 750);
    assert.equal(result.serviceChargeBps, 500);
    assert.equal(result.otherLevyMinor, 150050);
    assert.equal(result.secondaryCurrency, null);
    const invalid = PricingSettingsFormSchema.safeParse({
      ...values,
      taxPercent: 101,
    });
    assert.equal(invalid.success, false);
    if (!invalid.success)
      assert.deepEqual(invalid.error.issues[0].path, ['taxPercent']);
    const tracking = TrackingSettingsFormSchema.safeParse({
      gaId: 'invalid',
      pixelId: '',
      selectedLanguages: ['en'],
    });
    assert.equal(tracking.success, false);
    if (!tracking.success)
      assert.deepEqual(tracking.error.issues[0].path, ['gaId']);
  });

  it('keeps payment mode, accepted-method, deposit, and bank-account rules', () => {
    assert.equal(PaymentsSettingsFormSchema.parse(payment).depositBps, 3000);
    assert.equal(
      PaymentsSettingsFormSchema.parse({ ...payment, paymentMode: 'full' })
        .depositBps,
      0,
    );
    assert.equal(
      PaymentsSettingsFormSchema.safeParse({
        ...payment,
        paymentMode: 'pay_at_hotel',
      }).success,
      false,
    );
    assert.equal(
      PaymentsSettingsFormSchema.safeParse({ ...payment, depositPercent: 0 })
        .success,
      false,
    );
    const invalid = paymentsSettingsFormSchema(false).safeParse(payment);
    assert.equal(invalid.success, false);
    if (!invalid.success)
      assert.deepEqual(invalid.error.issues[0].path, ['allowTransfer']);
  });

  it('normalizes phones while retaining zero coordinates and omitting blank phone rows', () => {
    const result = ContactSettingsFormSchema.parse({
      settings: {
        address: 'Example address',
        city: 'Lagos',
        whatsappNumber: '',
        publicEmail: 'hello@example.com',
        contactFormRecipient: 'staff@example.com',
        latitude: 0,
        longitude: 0,
      },
      publicPhones: ['', '+2348012345678'],
    });
    assert.equal(result.latitude, 0);
    assert.deepEqual(result.publicPhones, ['+2348012345678']);
  });

  it('validates note/reply content and required template placeholders without inventing page content', () => {
    assert.equal(
      EnquiryNoteFormSchema.safeParse({ body: '   ' }).success,
      false,
    );
    assert.equal(
      EnquiryNoteFormSchema.parse({ body: '  Follow up  ' }).body,
      'Follow up',
    );
    assert.equal(
      EnquiryReplyFormSchema.safeParse({
        channel: 'email',
        body: '{{guest_name}}',
        closeAfterSending: false,
      }).success,
      false,
    );
    assert.equal(
      notificationTemplateFormSchema(['reference'], true).safeParse({
        subject: 'Booking',
        body: 'A message',
        isActive: true,
      }).success,
      false,
    );
    assert.equal(
      notificationTemplateFormSchema(['reference'], true).safeParse({
        subject: '{{reference}}',
        body: 'A message',
        isActive: true,
      }).success,
      true,
    );
    const page = PageEditorFormSchema.parse({
      title: 'Terms',
      status: 'draft',
      bodyMarkdown: '',
      structured: {},
    });
    assert.deepEqual(page.structured, {});
  });

  it('uses distinct query keys for versions, revisions, settings, and filtered galleries', () => {
    assert.notDeepEqual(
      queryKeys.admin.content.page('home'),
      queryKeys.admin.content.revisions('home'),
    );
    assert.notDeepEqual(
      queryKeys.admin.settings.bankAccounts(),
      queryKeys.admin.settings.socialLinks(),
    );
    assert.notDeepEqual(
      queryKeys.admin.content.gallery('page=1'),
      queryKeys.admin.content.gallery('page=2'),
    );
    assert.deepEqual(
      queryKeys.admin.content.gallery('page=1').slice(0, 3),
      queryKeys.admin.content.galleries(),
    );
  });

  it('preserves endpoint payloads and exposes step-up failures as structured service errors', async () => {
    const previous = apiClient.defaults.adapter;
    try {
      apiClient.defaults.adapter = async (config) => {
        assert.equal(config.url, '/admin/bank-accounts');
        assert.equal(config.method, 'post');
        assert.equal(JSON.parse(config.data).accountNumber, '1234567890');
        return {
          config,
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          data: {
            success: false,
            message: 'Please confirm your password.',
            data: { code: 'STEP_UP_REQUIRED' },
          },
        };
      };
      await assert.rejects(
        settingsService.saveBankAccount(undefined, {
          bankName: 'Bank',
          accountName: 'Hotel',
          accountNumber: '1234567890',
        }),
        (error: unknown) =>
          error instanceof ServiceError &&
          error.status === 403 &&
          error.body?.code === 'STEP_UP_REQUIRED',
      );
    } finally {
      apiClient.defaults.adapter = previous;
    }
  });
});
