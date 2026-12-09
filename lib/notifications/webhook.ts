import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';

import { notificationRecordSchema } from './client';

export function verifyNotificationSignature(
  raw: string,
  headers: Headers,
  secret: string,
  now = Date.now(),
): boolean {
  const timestamp = headers.get('x-notification-timestamp') ?? '';
  const signature = headers.get('x-notification-signature') ?? '';
  if (
    !/^\d{10,}$/.test(timestamp) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300 ||
    !/^v1=[a-f0-9]{64}$/.test(signature)
  )
    return false;
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${raw}`)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(3), 'hex'));
}
export const notificationEventSchema = z
  .object({
    id: z.uuid(),
    type: z.enum(['notification.sent', 'notification.failed']),
    created_at: z.iso.datetime(),
    data: notificationRecordSchema,
  })
  .refine(
    (event) => event.type === `notification.${event.data.status}`,
    ERROR_MESSAGES.EVENT_TYPE_AND_STATUS_MISMATCH,
  );
