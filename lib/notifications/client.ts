import { z } from 'zod';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';

export interface NotificationInput {
  request_id: string;
  notification_type: 'email';
  from: string;
  recipient: { email: string };
  template_code: string;
  variables: Record<string, string>;
}
// Payloads persisted before sender selection moved to Quill can omit `from`.
export type StoredNotificationInput = Omit<NotificationInput, 'from'> & {
  from?: string;
};
export const notificationRecordSchema = z.object({
  notification_id: z.uuid(),
  application_id: z.uuid(),
  request_id: z.uuid(),
  notification_type: z.literal('email'),
  status: z.enum(['queued', 'processing', 'sent', 'failed']),
  template_code: z.string(),
  template_version: z.number().int().positive(),
  attempts: z.number().int().nonnegative(),
  accepted: z.number().int().nonnegative(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  error: z.string().nullable(),
});
export type NotificationRecord = z.infer<typeof notificationRecordSchema>;

export class NotificationServiceError extends Error {
  constructor(
    public readonly status: number,
    public readonly retryAfterMs = 0,
    public readonly senderRequired = false,
  ) {
    super(ERROR_MESSAGES.NOTIFICATION_SERVICE_STATUS(status));
  }
}
export function notificationApiBase(): string | null {
  const { API_URL, APPLICATION_ID } = config.NOTIFICATIONS;
  if (
    !API_URL ||
    !APPLICATION_ID ||
    !z.uuid().safeParse(APPLICATION_ID).success ||
    /^0{8}-/.test(APPLICATION_ID)
  )
    return null;
  try {
    const url = new URL(API_URL);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      (config.isProd && url.protocol !== 'https:') ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.hostname.endsWith('.invalid')
    )
      return null;
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function notificationServiceConfigured(): boolean {
  const { API_KEY, WEBHOOK_SECRET } = config.NOTIFICATIONS;
  return Boolean(
    notificationApiBase() &&
    API_KEY &&
    !API_KEY.startsWith('replace-') &&
    WEBHOOK_SECRET &&
    !WEBHOOK_SECRET.startsWith('replace-') &&
    WEBHOOK_SECRET.length >= 32,
  );
}
export async function notificationRequest(
  path: string,
  input?: StoredNotificationInput,
): Promise<unknown> {
  if (!notificationServiceConfigured())
    throw new Error(
      ERROR_MESSAGES.NOTIFICATION_SERVICE_CONFIGURATION_IS_MISSING_OR_CONTAINS_PLACEHOLDERS,
    );
  const response = await fetch(
    `${config.NOTIFICATIONS.API_URL!.replace(/\/+$/, '')}${path}`,
    {
      method: input ? 'POST' : 'GET',
      headers: {
        'X-API-Key': config.NOTIFICATIONS.API_KEY!,
        ...(input ? { 'Content-Type': 'application/json' } : {}),
      },
      body: input ? JSON.stringify(input) : undefined,
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
      redirect: 'error',
    },
  );
  if (!response.ok || (input && response.status !== 202)) {
    const retry = response.headers.get('retry-after');
    const seconds = retry === null ? NaN : Number(retry);
    const delay = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(retry ?? '') - Date.now();
    let senderRequired = false;
    if (response.status === 400 && input && input.from === undefined) {
      const body = await response.json().catch(() => null);
      senderRequired =
        body?.message === 'from is required for email notifications';
    } else {
      await response.body?.cancel();
    }
    throw new NotificationServiceError(
      response.status,
      Number.isFinite(delay) ? Math.max(0, Math.min(86_400_000, delay)) : 0,
      senderRequired,
    );
  }
  return response.json();
}
export async function submitNotification(
  input: StoredNotificationInput,
): Promise<NotificationRecord> {
  const result = z
    .object({ data: notificationRecordSchema })
    .parse(await notificationRequest('/notifications/send', input));
  assertNotificationIdentity(
    result.data,
    input.request_id,
    input.template_code,
  );
  return result.data;
}
export async function getServiceNotification(
  id: string,
): Promise<NotificationRecord> {
  const result = z
    .object({ data: notificationRecordSchema })
    .parse(
      await notificationRequest(`/notifications/${encodeURIComponent(id)}`),
    );
  if (result.data.notification_id !== id)
    throw new Error(ERROR_MESSAGES.NOTIFICATION_SERVICE_IDENTITY_MISMATCH);
  return result.data;
}
export function assertNotificationIdentity(
  record: NotificationRecord,
  requestId: string,
  code: string,
): void {
  if (
    record.application_id !== config.NOTIFICATIONS.APPLICATION_ID ||
    record.request_id !== requestId ||
    record.template_code !== code
  )
    throw new Error(ERROR_MESSAGES.NOTIFICATION_SERVICE_IDENTITY_MISMATCH);
}
