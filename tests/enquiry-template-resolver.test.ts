import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_ENQUIRY_TEMPLATES,
  ENQUIRY_EDITOR_FIELDS,
  resolveEnquiryTemplate,
  sanitizeEmailHeader,
  SUPPORTED_PLACEHOLDERS,
} from '../lib/enquiries/template-resolver';
import {
  EnquiryReplyFormSchema,
  EnquiryReplySchema,
} from '../schemas/enquiries-admin.schema';

describe('Enquiry Template Resolver & Email Sanitizer', () => {
  it('1. Successfully resolves all supported placeholders in template', () => {
    const template =
      'Hello {{guest_name}}, welcome to {{hotel_name}}! Your stay from {{check_in}} to {{check_out}} for {{room_type}} ({{guests}} guest(s)) has been noted by {{staff_name}}.';

    const res = resolveEnquiryTemplate(template, {
      guest_name: 'Dr. Jane Doe',
      hotel_name: 'Quill Apartments & Suites',
      check_in: '2026-11-01',
      check_out: '2026-11-05',
      room_type: 'Executive Royal Suite',
      guests: 2,
      staff_name: 'Amara Okafor',
    });

    assert.strictEqual(res.success, true);
    if (res.success) {
      assert.strictEqual(
        res.resolved,
        'Hello Dr. Jane Doe, welcome to Quill Apartments & Suites! Your stay from 2026-11-01 to 2026-11-05 for Executive Royal Suite (2 guest(s)) has been noted by Amara Okafor.',
      );
    }
  });

  it('2. Uses sensible defaults for hotel_name and staff_name when omitted', () => {
    const template =
      'Greetings from {{hotel_name}}, {{guest_name}}! Signed, {{staff_name}}.';

    const res = resolveEnquiryTemplate(template, {
      guest_name: 'Chief Adeleke',
      // hotel_name omitted -> Quill Apartments
      // staff_name omitted -> Reservations Team
    });

    assert.strictEqual(res.success, true);
    if (res.success) {
      assert.strictEqual(
        res.resolved,
        'Greetings from Quill Apartments, Chief Adeleke! Signed, Reservations Team.',
      );
    }
  });

  it('3. Rejects resolution with list of unresolved placeholders when required fields are missing', () => {
    const template =
      'Hi {{guest_name}}, your booking from {{check_in}} to {{check_out}} for {{room_type}} is ready.';

    const res = resolveEnquiryTemplate(template, {
      guest_name: 'John',
      // check_in missing
      // check_out missing
      room_type: 'Standard Deluxe',
    });

    assert.strictEqual(res.success, false);
    if (!res.success) {
      assert.deepStrictEqual(res.unresolved.sort(), [
        '{{check_in}}',
        '{{check_out}}',
      ]);
    }
  });

  it('4. Rejects resolution if template contains unknown placeholder patterns', () => {
    const template =
      'Hello {{guest_name}}, your secret discount code is {{discount_coupon}}!';

    const res = resolveEnquiryTemplate(template, {
      guest_name: 'Chioma',
    });

    assert.strictEqual(res.success, false);
    if (!res.success) {
      assert.ok(res.unresolved.includes('{{discount_coupon}}'));
    }
  });

  it('5. Correctly handles special characters, quotes, and unicode in values without escaping corruption', () => {
    const template = 'Guest: {{guest_name}} | Note: {{room_type}}';
    const res = resolveEnquiryTemplate(template, {
      guest_name: 'Ngozi O\'Connor & Sons "VIP" <special>',
      room_type: 'Presidential Suite (₦150,000/night)',
    });

    assert.strictEqual(res.success, true);
    if (res.success) {
      assert.strictEqual(
        res.resolved,
        'Guest: Ngozi O\'Connor & Sons "VIP" <special> | Note: Presidential Suite (₦150,000/night)',
      );
    }
  });

  it('6. Sanitizes email subject headers by stripping CRLF and control characters', () => {
    const dangerousHeader =
      'Re: Booking Enquiry\r\nBcc: hacker@badactor.com\r\nSubject: Injected';
    const cleanHeader = sanitizeEmailHeader(dangerousHeader);

    assert.strictEqual(
      cleanHeader,
      'Re: Booking Enquiry  Bcc: hacker@badactor.com  Subject: Injected',
    );
    assert.strictEqual(cleanHeader.includes('\r'), false);
    assert.strictEqual(cleanHeader.includes('\n'), false);
  });

  it('7. Default starter templates compile cleanly with full variables', () => {
    const sampleVars = {
      guest_name: 'Tunde Bakare',
      hotel_name: 'Quill Luxury Apartments',
      check_in: '2026-12-10',
      check_out: '2026-12-14',
      room_type: 'Penthouse Suite',
      guests: 2,
      staff_name: 'Reception Desk',
    };

    for (const tpl of DEFAULT_ENQUIRY_TEMPLATES) {
      const subjectRes = resolveEnquiryTemplate(tpl.subject, sampleVars);
      assert.strictEqual(
        subjectRes.success,
        true,
        `Subject of ${tpl.key} failed to resolve`,
      );

      const bodyRes = resolveEnquiryTemplate(tpl.body, sampleVars);
      assert.strictEqual(
        bodyRes.success,
        true,
        `Body of ${tpl.key} failed to resolve`,
      );
    }
  });

  it('8. Verifies list of supported placeholders matches specifications', () => {
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{guest_name}}'));
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{hotel_name}}'));
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{check_in}}'));
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{check_out}}'));
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{room_type}}'));
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{guests}}'));
    assert.ok(SUPPORTED_PLACEHOLDERS.includes('{{staff_name}}'));
  });
});

describe('Enquiry editor defaults and send validation', () => {
  it('offers all six email starters and preserves the WhatsApp shortcut', () => {
    assert.deepEqual(
      DEFAULT_ENQUIRY_TEMPLATES.filter(
        (template) => template.channel === 'email',
      )
        .map((template) => template.key)
        .sort(),
      [
        'enquiry_reply_standard',
        'enquiry_reply_quote',
        'enquiry_reply_availability',
        'enquiry_reply_custom',
        'enquiry_reply_availability_confirmed',
        'enquiry_reply_alternative_dates',
      ].sort(),
    );
    assert.ok(
      DEFAULT_ENQUIRY_TEMPLATES.some(
        (template) => template.channel === 'whatsapp',
      ),
    );
  });

  it('blocks unfinished starter replies in both the editor and API until staff complete them', () => {
    for (const template of DEFAULT_ENQUIRY_TEMPLATES.filter(
      (template) => template.channel === 'email',
    )) {
      const result = resolveEnquiryTemplate(template.body, {
        guest_name: 'Jane Doe',
        hotel_name: 'Quill Apartments',
        check_in: '[Check-in Date]',
        check_out: '[Check-out Date]',
        room_type: '[Room Type]',
        guests: '[Guest Count]',
      });
      assert.ok(result.success);
      const payload = {
        channel: 'email',
        subject: 'Your enquiry',
        body: result.resolved,
        idempotencyKey: 'reply-test',
      };
      assert.equal(
        EnquiryReplySchema.safeParse(payload).success,
        false,
        template.key,
      );
      assert.equal(
        EnquiryReplyFormSchema.safeParse(payload).success,
        false,
        template.key,
      );
      for (const field of ENQUIRY_EDITOR_FIELDS) {
        payload.body = payload.body.replaceAll(field, 'Staff completed value');
      }
      assert.equal(
        EnquiryReplySchema.safeParse(payload).success,
        true,
        template.key,
      );
      assert.equal(
        EnquiryReplyFormSchema.safeParse(payload).success,
        true,
        template.key,
      );
    }
  });

  it('rejects unresolved backend fields but permits ordinary bracketed prose', () => {
    const payload = { channel: 'email', idempotencyKey: 'reply-test' };
    assert.equal(
      EnquiryReplySchema.safeParse({ ...payload, body: 'Dear {{guest_name}}' })
        .success,
      false,
    );
    assert.equal(
      EnquiryReplySchema.safeParse({
        ...payload,
        body: 'The fee [including breakfast] is NGN 50,000.',
      }).success,
      true,
    );
  });
});
