import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';

import { config } from '@/config';
import { db } from '@/db';
import { notificationLogs } from '@/db/schema';
import { logger } from '@/lib/logger';
import { retryDelay, type TaskResult } from '@/lib/workers/tasks';

import { renderNotification } from './render';

export const MAX_NOTIFICATION_ATTEMPTS = 5;
const RETRY_AFTER_MS = 5 * 60 * 1000;

/** Prepare bounded external delivery; the task executor commits apply + outcome. */
export async function prepareNotification(id: string): Promise<TaskResult> {
  const [notification] = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.id, id));
  if (
    !notification ||
    notification.channel !== 'email' ||
    notification.status === 'sent'
  )
    return { state: 'succeeded' };
  if (notification.status === 'failed')
    return { state: 'dead', error: notification.error ?? 'Delivery failed' };
  const url = config.NOTIFICATIONS.WEBHOOK_URL?.trim();
  if (!url)
    return {
      state: 'blocked',
      error: 'NOTIFICATION_WEBHOOK_URL is not configured',
    };
  const due = notification.lastAttemptAt
    ? notification.lastAttemptAt.getTime() + RETRY_AFTER_MS
    : 0;
  if (due > Date.now()) return { state: 'pending', delayMs: due - Date.now() };
  if (notification.attempts >= MAX_NOTIFICATION_ATTEMPTS)
    return {
      state: 'dead',
      error: 'Notification attempt limit reached',
      apply: async (tx) => {
        await tx
          .update(notificationLogs)
          .set({
            status: 'failed',
            error: 'Notification attempt limit reached',
          })
          .where(
            and(
              eq(notificationLogs.id, id),
              eq(notificationLogs.status, 'queued'),
            ),
          );
      },
    };
  const [claimed] = await db
    .update(notificationLogs)
    .set({
      attempts: sql`${notificationLogs.attempts}+1`,
      lastAttemptAt: new Date(),
    })
    .where(
      and(
        eq(notificationLogs.id, id),
        eq(notificationLogs.status, 'queued'),
        eq(notificationLogs.channel, 'email'),
        eq(notificationLogs.attempts, notification.attempts),
        or(
          isNull(notificationLogs.lastAttemptAt),
          lte(
            notificationLogs.lastAttemptAt,
            new Date(Date.now() - RETRY_AFTER_MS),
          ),
        ),
      ),
    )
    .returning();
  if (!claimed) return { state: 'pending', delayMs: RETRY_AFTER_MS };

  const condition = and(
    eq(notificationLogs.id, id),
    eq(notificationLogs.status, 'queued'),
    eq(notificationLogs.attempts, claimed.attempts),
    eq(notificationLogs.lastAttemptAt, claimed.lastAttemptAt!),
  );
  let permanent = false;
  let delayMs = Math.max(RETRY_AFTER_MS, retryDelay(claimed.attempts));
  try {
    const rendered = await renderNotification(claimed);
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': claimed.id,
      },
      body: JSON.stringify({
        id: claimed.id,
        reservationId: claimed.reservationId,
        templateKey: claimed.templateKey,
        to: claimed.recipient,
        subject: rendered.subject,
        body: rendered.body,
        dedupeKey: claimed.dedupeKey,
        createdAt: claimed.createdAt.toISOString(),
      }),
    });
    // Release the body/socket even if the receiver returns an unexpected payload.
    await response.body?.cancel();
    if (!response.ok) {
      permanent =
        response.status >= 400 &&
        response.status < 500 &&
        ![408, 425, 429].includes(response.status);
      const retryAfter = response.headers.get('retry-after');
      const seconds = retryAfter === null ? NaN : Number(retryAfter);
      const retryAt = retryAfter === null ? NaN : Date.parse(retryAfter);
      const requestedDelay = Number.isFinite(seconds)
        ? seconds * 1000
        : retryAt - Date.now();
      if (Number.isFinite(requestedDelay))
        delayMs = Math.max(delayMs, Math.min(86_400_000, requestedDelay));
      throw new Error(`Notification webhook returned ${response.status}`);
    }
    return {
      state: 'succeeded',
      apply: async (tx) => {
        await tx
          .update(notificationLogs)
          .set({ status: 'sent', sentAt: new Date(), error: null })
          .where(condition);
      },
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.slice(0, 500)
        : 'Notification send failed';
    const terminal = permanent || claimed.attempts >= MAX_NOTIFICATION_ATTEMPTS;
    logger.warn('notification.send_failed', {
      id,
      attempts: claimed.attempts,
      error,
    });
    return {
      state: terminal ? 'dead' : 'pending',
      delayMs,
      error: message,
      apply: async (tx) => {
        await tx
          .update(notificationLogs)
          .set({ status: terminal ? 'failed' : 'queued', error: message })
          .where(condition);
      },
    };
  }
}
