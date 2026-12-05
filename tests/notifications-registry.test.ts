import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  getTemplateRegistryEntry,
  listTemplateRegistry,
  resolvePlaceholders,
  validateTemplateVariables,
} from '../lib/notifications/registry';

describe('Notification Template Registry & Placeholder Validator', () => {
  it('1. Contains all mandatory and registered template keys', () => {
    const list = listTemplateRegistry();
    assert.ok(list.length >= 16);

    const confirmation = getTemplateRegistryEntry('booking_confirmation');
    assert.ok(confirmation);
    assert.strictEqual(confirmation.isMandatory, true);
    assert.strictEqual(confirmation.channel, 'email');

    const paymentReceipt = getTemplateRegistryEntry('payment_receipt');
    assert.ok(paymentReceipt);
    assert.strictEqual(paymentReceipt.isMandatory, true);
  });

  it('2. Rejects unknown placeholders', () => {
    const key = 'booking_confirmation';
    const body =
      'Dear {{guest_name}}, your booking {{reference}} with secret {{internal_secret_token}} is confirmed. {{check_in}} to {{check_out}}';
    const res = validateTemplateVariables(key, body, 'Subject');

    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('internal_secret_token')));
  });

  it('3. Rejects missing required placeholders', () => {
    const key = 'booking_confirmation';
    // Missing required: check_in, check_out
    const body =
      'Dear {{guest_name}}, your booking reference is {{reference}}.';
    const res = validateTemplateVariables(key, body, 'Subject');

    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('check_in')));
    assert.ok(res.errors.some((e) => e.includes('check_out')));
  });

  it('4. Rejects subject containing newlines or carriage returns (CRLF injection check)', () => {
    const key = 'booking_confirmation';
    const body =
      'Dear {{guest_name}}, reference {{reference}}, checkin {{check_in}}, checkout {{check_out}}';
    const invalidSubject =
      'Your Booking Confirmation\r\nBcc: hacker@example.com';

    const res = validateTemplateVariables(key, body, invalidSubject);
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('newline or carriage return')));
  });

  it('5. Handles names and notes with special characters and quotes safely', () => {
    const template = 'Dear {{guest_name}}, room: {{room_name}}!';
    const variables = {
      guest_name: "Dr. Chidi & Nneka O'Connor <VIP>",
      room_name: 'Presidential "Grand" Suite',
    };

    const resolved = resolvePlaceholders(template, variables);
    assert.strictEqual(
      resolved,
      'Dear Dr. Chidi & Nneka O\'Connor <VIP>, room: Presidential "Grand" Suite!',
    );
  });

  it('6. Rejects body over the 10,000 character limit', () => {
    const key = 'booking_confirmation';
    const hugeBody =
      'Dear {{guest_name}}, ref {{reference}}, checkin {{check_in}}, checkout {{check_out}} ' +
      'A'.repeat(10050);

    const res = validateTemplateVariables(key, hugeBody, 'Subject');
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('10,000 characters')));
  });
});
