import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { test } from 'node:test';

import { config } from '../config';
import {
  notificationServiceConfigured,
  NotificationServiceError,
  submitNotification,
  type NotificationInput,
} from '../lib/notifications/client';
import {
  notificationEventSchema,
  verifyNotificationSignature,
} from '../lib/notifications/webhook';

const applicationId = randomUUID();
const input: NotificationInput = {
  request_id: randomUUID(),
  notification_type: 'email',
  from: 'Quill Apartments <notifications@example.test>',
  recipient: { email: 'staff@example.test' },
  template_code: 'recipient_test_alert',
  variables: { staff_name: 'Test' },
};
const record = {
  notification_id: randomUUID(),
  application_id: applicationId,
  request_id: input.request_id,
  notification_type: 'email',
  status: 'queued',
  template_code: input.template_code,
  template_version: 1,
  attempts: 0,
  accepted: 0,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  error: null,
};

test('service client authenticates native submissions, validates acceptance and respects retry-after', async () => {
  const original = { ...config.NOTIFICATIONS };
  const originalFetch = globalThis.fetch;
  Object.assign(config.NOTIFICATIONS, {
    API_URL: 'https://notifications.example.test/api/v1/',
    API_KEY: 'test-key',
    APPLICATION_ID: applicationId,
    WEBHOOK_SECRET: 'test-signing-secret-longer-than-32-characters',
  });
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(
        url,
        'https://notifications.example.test/api/v1/notifications/send',
      );
      assert.equal(new Headers(init?.headers).get('x-api-key'), 'test-key');
      assert.equal(new Headers(init?.headers).has('Idempotency-Key'), false);
      assert.deepEqual(JSON.parse(String(init?.body)), input);
      return Response.json({ data: record }, { status: 202 });
    };
    assert.equal((await submitNotification(input)).status, 'queued');
    globalThis.fetch = async () =>
      Response.json(
        { data: { ...record, request_id: randomUUID() } },
        { status: 202 },
      );
    await assert.rejects(submitNotification(input), /identity mismatch/);
    globalThis.fetch = async () =>
      Response.json({}, { status: 429, headers: { 'Retry-After': '120' } });
    await assert.rejects(
      submitNotification(input),
      (error) =>
        error instanceof NotificationServiceError &&
        error.retryAfterMs === 120000,
    );
    globalThis.fetch = async () =>
      Response.json({ data: record }, { status: 200 });
    await assert.rejects(submitNotification(input), NotificationServiceError);
    globalThis.fetch = async () =>
      Response.json(
        { message: 'from is required for email notifications' },
        { status: 400 },
      );
    await assert.rejects(
      submitNotification({ ...input, from: undefined }),
      (error) =>
        error instanceof NotificationServiceError && error.senderRequired,
    );
    await assert.rejects(
      submitNotification(input),
      (error) =>
        error instanceof NotificationServiceError && !error.senderRequired,
    );
    config.NOTIFICATIONS.API_URL =
      'https://notifications.example.invalid/api/v1';
    assert.equal(notificationServiceConfigured(), false);
    await assert.rejects(submitNotification(input), /placeholders/);
  } finally {
    globalThis.fetch = originalFetch;
    Object.assign(config.NOTIFICATIONS, original);
  }
});

test('signed callbacks authenticate exact bytes and reject tampering, replay and invalid event types', () => {
  const secret = 'test-signing-secret-longer-than-32-characters';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const event = {
    id: randomUUID(),
    type: 'notification.sent',
    created_at: new Date().toISOString(),
    data: { ...record, status: 'sent', accepted: 1 },
  };
  const raw = JSON.stringify(event);
  const signature =
    'v1=' +
    createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  const headers = new Headers({
    'x-notification-timestamp': timestamp,
    'x-notification-signature': signature,
  });
  assert.equal(verifyNotificationSignature(raw, headers, secret), true);
  assert.equal(verifyNotificationSignature(raw + ' ', headers, secret), false);
  assert.equal(verifyNotificationSignature(raw, headers, 'wrong-key'), false);
  assert.equal(
    verifyNotificationSignature(raw, headers, secret, Date.now() + 301000),
    false,
  );
  headers.set('x-notification-signature', 'v1=invalid');
  assert.equal(verifyNotificationSignature(raw, headers, secret), false);
  assert.equal(notificationEventSchema.safeParse(event).success, true);
  assert.equal(
    notificationEventSchema.safeParse({ ...event, type: 'notification.failed' })
      .success,
    false,
  );
});
