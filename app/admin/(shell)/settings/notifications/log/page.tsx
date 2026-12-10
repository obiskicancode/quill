import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';

import { PageHeader } from '@/components/admin/PageHeader';
import { DeliveryLogClient } from '@/components/admin/settings/DeliveryLogClient';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { db } from '@/db';
import { notificationLogs, reservations } from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';

export const metadata = {
  title: 'Delivery Log | Admin',
};

function maskRecipient(recipient: string): string {
  if (recipient.includes('@')) {
    const [local, domain] = recipient.split('@');
    if (local.length <= 2) return `${local[0]}*@${domain}`;
    return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
  }
  if (recipient.startsWith('+')) {
    return `${recipient.slice(0, 4)}****${recipient.slice(-4)}`;
  }
  return '******';
}

export default async function NotificationDeliveryLogPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  await requireAdminPage('settings.hotel.manage');

  const params = await searchParams;
  const status = params.status as
    'queued' | 'submitted' | 'processing' | 'sent' | 'failed' | undefined;
  const templateKey = params.templateKey;
  const channel = params.channel as 'email' | 'whatsapp' | 'sms' | undefined;
  const startDate = params.startDate;
  const endDate = params.endDate;
  const page = Math.max(1, parseInt(params.page || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(params.limit || '25', 10)));
  const offset = (page - 1) * limit;

  const conditions = [];

  if (
    status &&
    ['queued', 'submitted', 'processing', 'sent', 'failed'].includes(status)
  ) {
    conditions.push(eq(notificationLogs.status, status));
  }
  if (templateKey) {
    conditions.push(eq(notificationLogs.templateKey, templateKey));
  }
  if (channel && ['email', 'whatsapp', 'sms'].includes(channel)) {
    conditions.push(eq(notificationLogs.channel, channel));
  }
  if (startDate) {
    conditions.push(gte(notificationLogs.createdAt, new Date(startDate)));
  }
  if (endDate) {
    conditions.push(lte(notificationLogs.createdAt, new Date(endDate)));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRes] = await db
    .select({ count: sql<number>`count(*)` })
    .from(notificationLogs)
    .where(whereClause);

  const total = Number(countRes?.count ?? 0);

  const rows = await db
    .select({
      log: notificationLogs,
      reservationRef: reservations.reference,
    })
    .from(notificationLogs)
    .leftJoin(reservations, eq(notificationLogs.reservationId, reservations.id))
    .where(whereClause)
    .orderBy(desc(notificationLogs.createdAt))
    .limit(limit)
    .offset(offset);

  const logs = rows.map(({ log, reservationRef }) => ({
    id: log.id,
    templateKey: log.templateKey || 'unknown',
    channel: log.channel,
    recipientMasked: maskRecipient(log.recipient),
    recipientFull: log.recipient,
    subject: log.subject,
    status: log.status,
    attempts: log.attempts,
    providerAttempts: log.providerAttempts,
    serviceNotificationId: log.serviceNotificationId,
    lastAttemptAt: log.lastAttemptAt
      ? new Date(log.lastAttemptAt).toISOString()
      : null,
    sentAt: log.sentAt ? new Date(log.sentAt).toISOString() : null,
    error: log.error,
    reservationId: log.reservationId,
    reservationRef,
    createdAt: new Date(log.createdAt).toISOString(),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Delivery Log"
        description="Audit log of message attempts, delivery statuses, errors and retries."
      />

      <SettingsNav />

      <DeliveryLogClient
        logs={logs}
        pagination={{
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        }}
      />
    </div>
  );
}
