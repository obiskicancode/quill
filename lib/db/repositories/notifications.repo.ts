/**
 * Persistence helpers for per-template recipients and
 * the delivery log.
 */
import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, lte, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  auditLogs,
  notificationLogs,
  notificationRecipients,
  reservations,
} from '@/db/schema';
import type {
  AuditLog,
  NewNotificationLog,
  NewNotificationRecipient,
  NotificationLog,
  NotificationRecipient,
} from '@/db/types';

/** Lists recipients, optionally filtered by template key. */
export async function listNotificationRecipients(
  templateKey?: string,
): Promise<NotificationRecipient[]> {
  if (templateKey) {
    return db
      .select()
      .from(notificationRecipients)
      .where(eq(notificationRecipients.templateKey, templateKey));
  }
  return db.select().from(notificationRecipients);
}

/** Inserts a recipient and returns the created row. */
export async function createNotificationRecipient(
  data: NewNotificationRecipient,
): Promise<NotificationRecipient> {
  const [row] = await db
    .insert(notificationRecipients)
    .values(data)
    .returning();
  return row;
}

/**
 * Partially updates a recipient, stamping `updatedAt`; returns `null` when no
 * row matched.
 */
export async function updateNotificationRecipient(
  id: string,
  data: Partial<NewNotificationRecipient>,
): Promise<NotificationRecipient | null> {
  const [row] = await db
    .update(notificationRecipients)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(notificationRecipients.id, id))
    .returning();
  return row ?? null;
}

/** Inserts a delivery-log entry and returns the created row. */
export async function createNotificationLog(
  data: NewNotificationLog,
  executor: Pick<typeof db, 'insert'> = db,
): Promise<NotificationLog> {
  const [row] = await executor
    .insert(notificationLogs)
    .values(data)
    .returning();
  return row;
}

/**
 * Lists delivery logs, newest first, optionally filtered by reservation.
 */
export async function listNotificationLogs(
  reservationId?: string,
): Promise<NotificationLog[]> {
  if (reservationId) {
    return db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.reservationId, reservationId))
      .orderBy(desc(notificationLogs.createdAt));
  }
  return db
    .select()
    .from(notificationLogs)
    .orderBy(desc(notificationLogs.createdAt));
}

/**
 * Partially updates a delivery log; returns `null` when no row matched. Unlike
 * the other update helpers here, it does not stamp an `updatedAt` value.
 */
export async function updateNotificationLog(
  id: string,
  data: Partial<NewNotificationLog>,
): Promise<NotificationLog | null> {
  const [row] = await db
    .update(notificationLogs)
    .set(data)
    .where(eq(notificationLogs.id, id))
    .returning();
  return row ?? null;
}

/** Returns a recipient by id. */
export async function getNotificationRecipientById(
  id: string,
): Promise<NotificationRecipient | null> {
  const [row] = await db
    .select()
    .from(notificationRecipients)
    .where(eq(notificationRecipients.id, id))
    .limit(1);
  return row ?? null;
}

/** Deletes a notification recipient by id. */
export async function deleteNotificationRecipient(id: string): Promise<void> {
  await db
    .delete(notificationRecipients)
    .where(eq(notificationRecipients.id, id));
}

/** Checks recipient destination uniqueness, case-insensitively. */
export async function hasNotificationRecipientDestination(
  channel: 'email' | 'whatsapp' | 'sms',
  destination: string,
  excludeId?: string,
): Promise<boolean> {
  const column =
    channel === 'email'
      ? notificationRecipients.email
      : notificationRecipients.phone;
  const conditions = [sql`lower(${column}) = lower(${destination})`];
  if (excludeId)
    conditions.push(sql`${notificationRecipients.id} <> ${excludeId}`);
  const [row] = await db
    .select({ id: notificationRecipients.id })
    .from(notificationRecipients)
    .where(and(...conditions))
    .limit(1);
  return Boolean(row);
}

/** Keeps at least one active email recipient subscribed to booking alerts. */
export async function hasOtherActiveBookingEmailRecipient(
  excludeId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: notificationRecipients.id })
    .from(notificationRecipients)
    .where(
      and(
        eq(notificationRecipients.isActive, true),
        or(
          eq(notificationRecipients.templateKey, 'booking'),
          eq(notificationRecipients.templateKey, 'booking,enquiry'),
        ),
        sql`${notificationRecipients.email} is not null`,
        sql`${notificationRecipients.id} <> ${excludeId}`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Returns whether a recent notification log exists for a rate-limit key. */
export async function hasRecentNotificationLog(params: {
  recipient: string;
  after: Date;
  templateKey?: string;
}): Promise<boolean> {
  const conditions = [
    eq(notificationLogs.recipient, params.recipient),
    gte(notificationLogs.createdAt, params.after),
  ];
  if (params.templateKey)
    conditions.push(eq(notificationLogs.templateKey, params.templateKey));
  const [row] = await db
    .select({ id: notificationLogs.id })
    .from(notificationLogs)
    .where(and(...conditions))
    .limit(1);
  return Boolean(row);
}

export type NotificationLogFilters = {
  status?: NotificationLog['status'];
  templateKey?: string;
  channel?: 'email' | 'whatsapp' | 'sms';
  startDate?: Date;
  endDate?: Date;
  page: number;
  limit: number;
};

/** Lists delivery logs and total count for the admin log view. */
export async function listAdminNotificationLogs(
  filters: NotificationLogFilters,
) {
  const conditions = [];
  if (filters.status)
    conditions.push(eq(notificationLogs.status, filters.status));
  if (filters.templateKey)
    conditions.push(eq(notificationLogs.templateKey, filters.templateKey));
  if (filters.channel)
    conditions.push(eq(notificationLogs.channel, filters.channel));
  if (filters.startDate)
    conditions.push(gte(notificationLogs.createdAt, filters.startDate));
  if (filters.endDate)
    conditions.push(lte(notificationLogs.createdAt, filters.endDate));
  const where = conditions.length ? and(...conditions) : undefined;
  const [count] = await db
    .select({ count: sql<number>`count(*)` })
    .from(notificationLogs)
    .where(where);
  const rows = await db
    .select({ log: notificationLogs, reservationRef: reservations.reference })
    .from(notificationLogs)
    .leftJoin(reservations, eq(notificationLogs.reservationId, reservations.id))
    .where(where)
    .orderBy(desc(notificationLogs.createdAt))
    .limit(filters.limit)
    .offset((filters.page - 1) * filters.limit);
  return { total: Number(count?.count ?? 0), rows };
}

/** Returns one log row by id. */
export async function getNotificationLogById(
  id: string,
): Promise<NotificationLog | null> {
  const [row] = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.id, id))
    .limit(1);
  return row ?? null;
}

/** Retry an unaccepted request unchanged; confirmed service failures get a new identity. */
export async function queueNotificationLogRetry(
  id: string,
  actor?: Pick<AuditLog, 'actorId' | 'actorRole'>,
) {
  return db.transaction(async (tx) => {
    const [log] = await tx
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.id, id))
      .for('update');
    if (!log || log.status !== 'failed' || log.channel !== 'email') return null;
    const priorResend = (
      log.providerResponse as { resendNotificationId?: string } | null
    )?.resendNotificationId;
    if (priorResend) {
      const [existing] = await tx
        .select()
        .from(notificationLogs)
        .where(eq(notificationLogs.id, priorResend));
      return existing ?? null;
    }
    if (log.serviceNotificationId) {
      // Only a recorded terminal failure permits a new service request.
      const resendId = randomUUID();
      const [created] = await tx
        .insert(notificationLogs)
        .values({
          id: resendId,
          templateKey: log.templateKey,
          submissionPayload: log.submissionPayload
            ? { ...log.submissionPayload, request_id: resendId }
            : null,
          channel: 'email',
          recipient: log.recipient,
          reservationId: log.reservationId,
          subject: log.subject,
          variables: log.submissionPayload?.variables ?? log.variables,
          status: 'queued',
          providerResponse: { resendOf: log.id },
        })
        .returning();
      await tx
        .update(notificationLogs)
        .set({
          providerResponse: {
            ...((log.providerResponse as Record<string, unknown>) ?? {}),
            resendNotificationId: created.id,
          },
        })
        .where(eq(notificationLogs.id, id));
      await tx.insert(auditLogs).values({
        ...actor,
        entity: 'notification',
        entityId: log.id,
        action: 'notification_resend',
        changes: { newNotificationId: created.id },
      });
      return created;
    }
    const [updated] = await tx
      .update(notificationLogs)
      .set({ status: 'queued', attempts: 0, lastAttemptAt: null, error: null })
      .where(eq(notificationLogs.id, id))
      .returning();
    return updated;
  });
}

/** Bounded explicit retries. Each row is locked and rechecked before a resend. */
export async function queueFailedNotificationLogs(
  filters: {
    templateKey?: string;
    channel?: 'email' | 'whatsapp' | 'sms';
    startDate?: Date;
    endDate?: Date;
  },
  actor?: Pick<AuditLog, 'actorId' | 'actorRole'>,
) {
  const conditions = [
    eq(notificationLogs.status, 'failed'),
    eq(notificationLogs.channel, 'email'),
  ];
  if (filters.templateKey)
    conditions.push(eq(notificationLogs.templateKey, filters.templateKey));
  if (filters.channel)
    conditions.push(eq(notificationLogs.channel, filters.channel));
  if (filters.startDate)
    conditions.push(gte(notificationLogs.createdAt, filters.startDate));
  if (filters.endDate)
    conditions.push(lte(notificationLogs.createdAt, filters.endDate));
  const eligible = await db
    .select({ id: notificationLogs.id })
    .from(notificationLogs)
    .where(and(...conditions))
    .limit(50);
  let retriedCount = 0;
  for (const { id } of eligible)
    if (await queueNotificationLogRetry(id, actor)) retriedCount++;
  return { eligibleCount: eligible.length, retriedCount };
}
