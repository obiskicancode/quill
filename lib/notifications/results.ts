import { and, eq, isNull, lte, or } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { notificationLogs } from '@/db/schema';
import type { TaskTransaction } from '@/lib/workers/tasks';

import { assertNotificationIdentity, type NotificationRecord } from './client';

/** A callback and a submission response may race; terminal results never regress. */
export async function applyNotificationResult(
  tx: TaskTransaction,
  record: NotificationRecord,
): Promise<void> {
  const [log] = await tx
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.id, record.request_id))
    .for('update');
  if (!log?.submissionPayload)
    throw new Error(ERROR_MESSAGES.UNKNOWN_NOTIFICATION_REQUEST);
  assertNotificationIdentity(
    record,
    log.id,
    log.submissionPayload.template_code,
  );
  if (
    log.serviceNotificationId &&
    log.serviceNotificationId !== record.notification_id
  )
    throw new Error(ERROR_MESSAGES.NOTIFICATION_SERVICE_IDENTITY_MISMATCH);
  const terminal = record.status === 'sent' || record.status === 'failed';
  if (
    (log.status === 'sent' ||
      (log.status === 'failed' && log.serviceNotificationId)) &&
    log.status !== record.status
  )
    return;
  await tx
    .update(notificationLogs)
    .set({
      serviceNotificationId: record.notification_id,
      submittedAt: log.submittedAt ?? new Date(record.created_at),
      serviceUpdatedAt: new Date(record.updated_at),
      providerAttempts: record.attempts,
      status: record.status === 'queued' ? 'submitted' : record.status,
      sentAt:
        record.status === 'sent' ? new Date(record.updated_at) : log.sentAt,
      error: record.error,
      // Keep only the frozen submission as the source for any explicit resend.
      ...(terminal ? { variables: null } : {}),
    })
    .where(
      and(
        eq(notificationLogs.id, log.id),
        or(
          isNull(notificationLogs.serviceUpdatedAt),
          lte(notificationLogs.serviceUpdatedAt, new Date(record.updated_at)),
        ),
      ),
    );
}
