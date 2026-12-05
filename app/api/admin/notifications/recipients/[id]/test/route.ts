import { guardAdminApi } from '@/lib/auth/guards';
import {
  createNotificationLog,
  getNotificationRecipientById,
  hasRecentNotificationLog,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  const recipient = await getNotificationRecipientById(id);

  if (!recipient) {
    return apiFail(404, 'Recipient not found', undefined, { noCache: true });
  }

  const destination = recipient.email || recipient.phone || '';
  const channel = recipient.email ? 'email' : 'whatsapp';

  if (channel !== 'email') {
    return apiFail(
      400,
      'WhatsApp and SMS direct sending is not connected. Test alerts can only be sent to email channels.',
      { channel, connected: false },
      { noCache: true },
    );
  }

  // Rate limit: 1 test alert every 30 seconds to the same recipient destination
  const thirtySecondsAgo = new Date(Date.now() - 30 * 1000);
  const recent = await hasRecentNotificationLog({
    recipient: destination,
    after: thirtySecondsAgo,
  });

  if (recent) {
    return apiFail(
      429,
      'Please wait 30 seconds before sending another test alert to this recipient.',
      undefined,
      {
        noCache: true,
      },
    );
  }

  const log = await createNotificationLog({
    templateKey: 'recipient_test_alert',
    channel: 'email',
    recipient: destination,
    subject: '[TEST ALERT] Staff notification setup',
    body: `Hello,\n\nThis is a test notification confirming that this email address (${destination}) is configured to receive hotel alerts.\n\nTriggered by staff member: ${context.user.firstName} ${context.user.lastName}\nTimestamp: ${new Date().toISOString()}`,
    status: 'queued',
  });

  return apiOk(
    {
      success: true,
      destination,
      logId: log.id,
      message: `Test alert successfully queued to ${destination}.`,
    },
    { noCache: true },
  );
}
