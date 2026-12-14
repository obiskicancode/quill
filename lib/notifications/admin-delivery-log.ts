import {
  notificationChannelEnum,
  notificationStatusEnum,
} from '@/db/schema/enums';
import { listAdminNotificationLogs } from '@/lib/db/repositories/notifications.repo';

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

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = value?.trim() ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) ? Math.max(1, parsed) : fallback;
}

function validDate(value: string | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

export async function getAdminDeliveryLog(
  getParam: (key: string) => string | undefined,
) {
  const page = positiveInteger(getParam('page'), 1);
  const limit = Math.min(100, positiveInteger(getParam('limit'), 25));
  const { total, rows } = await listAdminNotificationLogs({
    status: notificationStatusEnum.enumValues.find(
      (status) => status === getParam('status'),
    ),
    channel: notificationChannelEnum.enumValues.find(
      (channel) => channel === getParam('channel'),
    ),
    templateKey: getParam('templateKey'),
    startDate: validDate(getParam('startDate')),
    endDate: validDate(getParam('endDate')),
    page,
    limit,
  });

  const items = rows.map(({ log, reservationRef }) => ({
    id: log.id,
    templateKey: log.templateKey,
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

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}
