/**
 * Persistence helpers for notification templates, per-template recipients, and
 * the delivery log.
 */
import { and, desc, eq, gte, inArray, lt, lte, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  notificationLogs,
  notificationRecipients,
  notificationTemplates,
  reservations,
  staffUsers,
} from '@/db/schema';
import type {
  NewNotificationLog,
  NewNotificationRecipient,
  NewNotificationTemplate,
  NotificationLog,
  NotificationRecipient,
  NotificationTemplate,
} from '@/db/types';

/** Lists templates, optionally limited to active ones. */
export async function listNotificationTemplates(
  activeOnly = false,
): Promise<NotificationTemplate[]> {
  if (activeOnly) {
    return db
      .select()
      .from(notificationTemplates)
      .where(eq(notificationTemplates.isActive, true));
  }
  return db.select().from(notificationTemplates);
}

/** Finds a template by its unique key, or `null` when absent. */
export async function getNotificationTemplateByKey(
  key: string,
): Promise<NotificationTemplate | null> {
  const [row] = await db
    .select()
    .from(notificationTemplates)
    .where(eq(notificationTemplates.key, key))
    .limit(1);
  return row ?? null;
}

/** Inserts a template and returns the created row. */
export async function createNotificationTemplate(
  data: NewNotificationTemplate,
): Promise<NotificationTemplate> {
  const [row] = await db.insert(notificationTemplates).values(data).returning();
  return row;
}

/**
 * Partially updates a template, stamping `updatedAt`; returns `null` when no row
 * matched.
 */
export async function updateNotificationTemplate(
  id: string,
  data: Partial<NewNotificationTemplate>,
): Promise<NotificationTemplate | null> {
  const [row] = await db
    .update(notificationTemplates)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(notificationTemplates.id, id))
    .returning();
  return row ?? null;
}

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

/** Loads customized notification templates with the editor's display name. */
export async function listNotificationTemplatesWithEditors() {
  return db
    .select({
      template: notificationTemplates,
      staff: { firstName: staffUsers.firstName, lastName: staffUsers.lastName },
    })
    .from(notificationTemplates)
    .leftJoin(staffUsers, eq(notificationTemplates.updatedBy, staffUsers.id));
}

/** Loads a template by its registered key and delivery channel. */
export async function getNotificationTemplateByKeyAndChannel(
  key: string,
  channel: 'email' | 'whatsapp' | 'sms',
): Promise<NotificationTemplate | null> {
  const [row] = await db
    .select()
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.key, key),
        eq(notificationTemplates.channel, channel),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Creates or updates a notification template override. */
export async function saveNotificationTemplateOverride(params: {
  key: string;
  name: string;
  channel: 'email' | 'whatsapp' | 'sms';
  subject: string | null;
  body: string;
  isActive: boolean;
  updatedBy: string;
}): Promise<NotificationTemplate> {
  const existing = await getNotificationTemplateByKeyAndChannel(
    params.key,
    params.channel,
  );
  if (existing) {
    const [row] = await db
      .update(notificationTemplates)
      .set({ ...params, updatedAt: new Date() })
      .where(eq(notificationTemplates.id, existing.id))
      .returning();
    return row;
  }
  const [row] = await db
    .insert(notificationTemplates)
    .values(params)
    .returning();
  return row;
}

/** Removes a custom template override. */
export async function deleteNotificationTemplateOverride(
  key: string,
  channel: 'email' | 'whatsapp' | 'sms',
): Promise<void> {
  await db
    .delete(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.key, key),
        eq(notificationTemplates.channel, channel),
      ),
    );
}

export type NotificationLogFilters = {
  status?: 'queued' | 'sent' | 'failed';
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

/** Atomically requeues a retryable failed email notification. */
export async function queueNotificationLogRetry(
  id: string,
  maxAttempts: number,
) {
  const [row] = await db
    .update(notificationLogs)
    .set({ status: 'queued', lastAttemptAt: null, error: null })
    .where(
      and(
        eq(notificationLogs.id, id),
        eq(notificationLogs.status, 'failed'),
        eq(notificationLogs.channel, 'email'),
        lte(notificationLogs.attempts, maxAttempts - 1),
      ),
    )
    .returning();
  return row ?? null;
}

/** Requeues up to 50 failed email notifications matching filters. */
export async function queueFailedNotificationLogs(
  filters: {
    templateKey?: string;
    channel?: 'email' | 'whatsapp' | 'sms';
    startDate?: Date;
    endDate?: Date;
  },
  maxAttempts: number,
) {
  const conditions = [
    eq(notificationLogs.status, 'failed'),
    lt(notificationLogs.attempts, maxAttempts),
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
  if (!eligible.length) return { eligibleCount: 0, retriedCount: 0 };
  const ids = eligible.map(({ id }) => id);
  const retried = await db
    .update(notificationLogs)
    .set({ status: 'queued', lastAttemptAt: null, error: null })
    .where(
      and(
        inArray(notificationLogs.id, ids),
        eq(notificationLogs.status, 'failed'),
        eq(notificationLogs.channel, 'email'),
        lt(notificationLogs.attempts, maxAttempts),
      ),
    )
    .returning({ id: notificationLogs.id });
  return { eligibleCount: eligible.length, retriedCount: retried.length };
}
