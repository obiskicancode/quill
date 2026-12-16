import { and, eq, isNull, sql } from 'drizzle-orm';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { notificationLogs } from '@/db/schema';
import { retryDelay, type TaskResult } from '@/lib/workers/tasks';

import {
  getServiceNotification,
  notificationServiceConfigured,
  NotificationServiceError,
  submitNotification,
  type NotificationInput,
} from './client';
import { isGuestEventObsolete } from './guest-events';
import { buildNotificationInput } from './payload';
import { NotificationConfigurationError } from './registry';
import { applyNotificationResult } from './results';

const POLL_INTERVAL_MS = 60_000;

/** Quill retries submission; the service owns SMTP retries. Accepted jobs are only polled. */
export async function prepareNotification(id: string): Promise<TaskResult> {
  let [log] = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.id, id));
  if (!log || log.channel !== 'email' || log.status === 'sent')
    return { state: 'succeeded' };
  if (log.status === 'failed')
    return {
      state: 'dead',
      error: log.error ?? ERROR_MESSAGES.NOTIFICATION_FAILED,
    };
  if (!notificationServiceConfigured())
    return {
      state: 'blocked',
      error:
        ERROR_MESSAGES.NOTIFICATION_SERVICE_CONFIGURATION_IS_MISSING_OR_CONTAINS_PLACEHOLDERS,
    };
  const accepted = Boolean(log.serviceNotificationId);
  const from = config.NOTIFICATIONS.FROM;
  try {
    if (!accepted && (await isGuestEventObsolete(log))) {
      const error =
        'This notification is no longer applicable; no new submission was made.';
      return {
        state: 'dead',
        error,
        apply: async (tx) => {
          await tx
            .update(notificationLogs)
            .set({
              status: 'failed',
              error,
              providerResponse: {
                ...(log.providerResponse as Record<string, unknown> | null),
                obsolete: true,
              },
            })
            .where(
              and(
                eq(notificationLogs.id, id),
                isNull(notificationLogs.serviceNotificationId),
              ),
            );
        },
      };
    }
    if (!accepted && !log.submissionPayload) {
      if (!from)
        return {
          state: 'blocked',
          error: ERROR_MESSAGES.NOTIFICATION_FROM_IS_MISSING,
        };
      let payload: NotificationInput;
      try {
        payload = { ...(await buildNotificationInput(log)), from };
      } catch (error) {
        if (!(error instanceof NotificationConfigurationError)) throw error;
        return {
          state: 'blocked',
          error: ERROR_MESSAGES.NOTIFICATION_DETAILS_MISSING,
        };
      }
      await db
        .update(notificationLogs)
        .set({ submissionPayload: payload })
        .where(
          and(
            eq(notificationLogs.id, id),
            isNull(notificationLogs.submissionPayload),
          ),
        );
      [log] = await db
        .select()
        .from(notificationLogs)
        .where(eq(notificationLogs.id, id));
    }
    if (!accepted)
      await db
        .update(notificationLogs)
        .set({
          attempts: sql`${notificationLogs.attempts}+1`,
          lastAttemptAt: new Date(),
        })
        .where(eq(notificationLogs.id, id));
    const record = log.serviceNotificationId
      ? await getServiceNotification(log.serviceNotificationId)
      : await submitNotification(log.submissionPayload!);
    return {
      state:
        record.status === 'sent'
          ? 'succeeded'
          : record.status === 'failed'
            ? 'dead'
            : 'pending',
      delayMs: POLL_INTERVAL_MS,
      error: record.error ?? undefined,
      apply: (tx) => applyNotificationResult(tx, record),
    };
  } catch (error) {
    const payload = log.submissionPayload;
    // Replay the old payload first: the gateway checks its fingerprint before requiring a sender.
    if (
      !accepted &&
      payload &&
      payload.from === undefined &&
      error instanceof NotificationServiceError &&
      error.senderRequired
    ) {
      if (!from)
        return {
          state: 'blocked',
          error: ERROR_MESSAGES.NOTIFICATION_FROM_IS_MISSING,
        };
      await db
        .update(notificationLogs)
        .set({ submissionPayload: { ...payload, from } })
        .where(
          and(
            eq(notificationLogs.id, id),
            isNull(notificationLogs.serviceNotificationId),
            sql`${notificationLogs.submissionPayload}->>'from' is null`,
          ),
        );
      return { state: 'pending' };
    }
    // Never create a new request to work around an ambiguous outcome or a 409.
    const permanent =
      error instanceof NotificationServiceError &&
      [400, 409].includes(error.status) &&
      !accepted;
    const message =
      error instanceof NotificationServiceError
        ? error.message
        : ERROR_MESSAGES.NOTIFICATION_SERVICE_REQUEST_FAILED;
    return {
      state: permanent
        ? 'dead'
        : error instanceof NotificationServiceError &&
            [401, 403, 404, 422].includes(error.status)
          ? 'blocked'
          : 'pending',
      delayMs: Math.max(
        POLL_INTERVAL_MS,
        retryDelay(log.attempts + 1),
        error instanceof NotificationServiceError ? error.retryAfterMs : 0,
      ),
      error: message,
      apply: async (tx) => {
        await tx
          .update(notificationLogs)
          .set({
            ...(permanent ? { status: 'failed' as const } : {}),
            error: message,
          })
          .where(
            and(
              eq(notificationLogs.id, id),
              isNull(notificationLogs.serviceNotificationId),
              eq(notificationLogs.status, 'queued'),
            ),
          );
      },
    };
  }
}
