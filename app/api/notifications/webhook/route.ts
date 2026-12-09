import { config } from '@/config';
import { db } from '@/db';
import { notificationEvents } from '@/db/schema';
import { applyNotificationResult } from '@/lib/notifications/results';
import {
  notificationEventSchema,
  verifyNotificationSignature,
} from '@/lib/notifications/webhook';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  const secret = config.NOTIFICATIONS.WEBHOOK_SECRET;
  if (!secret || secret.startsWith('replace-') || secret.length < 32)
    return new Response(null, { status: 503 });
  // Bound the raw body before parsing or signing it.
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 65536) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!verifyNotificationSignature(raw, request.headers, secret))
    return new Response(null, { status: 401 });
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = notificationEventSchema.safeParse(input);
  if (!parsed.success) return new Response(null, { status: 400 });
  const event = parsed.data;
  if (
    request.headers.get('x-notification-event-id') !== event.id ||
    event.data.application_id !== config.NOTIFICATIONS.APPLICATION_ID
  )
    return new Response(null, { status: 403 });
  try {
    await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(notificationEvents)
        .values({ id: event.id, notificationId: event.data.request_id })
        .onConflictDoNothing()
        .returning();
      if (inserted.length) await applyNotificationResult(tx, event.data);
    });
  } catch {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 204 });
}
