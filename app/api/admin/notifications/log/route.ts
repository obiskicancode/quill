import { guardAdminApi } from '@/lib/auth/guards';
import { listAdminNotificationLogs } from '@/lib/db/repositories/notifications.repo';
import { apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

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

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const status = url.searchParams.get('status') as
    'queued' | 'submitted' | 'processing' | 'sent' | 'failed' | null;
  const templateKey = url.searchParams.get('templateKey');
  const channel = url.searchParams.get('channel') as
    'email' | 'whatsapp' | 'sms' | null;
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(
    100,
    Math.max(1, parseInt(url.searchParams.get('limit') || '25', 10)),
  );
  const { total, rows } = await listAdminNotificationLogs({
    status: status ?? undefined,
    templateKey: templateKey ?? undefined,
    channel: channel ?? undefined,
    startDate: startDate ? new Date(startDate) : undefined,
    endDate: endDate ? new Date(endDate) : undefined,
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

  return apiOk(
    {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
    { noCache: true },
  );
}
