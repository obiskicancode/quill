import { ERROR_MESSAGES } from '@/constants/error-messages';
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
    return apiFail(404, ERROR_MESSAGES.RECIPIENT_NOT_FOUND, undefined, {
      noCache: true,
    });
  }

  const destination = recipient.email || recipient.phone || '';
  const channel = recipient.email ? 'email' : 'whatsapp';

  if (channel !== 'email') {
    return apiFail(
      400,
      ERROR_MESSAGES.WHATSAPP_AND_SMS_DIRECT_SENDING_IS_NOT_CONNECTED_TEST_ALERTS_CAN_ONLY_BE_SENT_TO_EMAIL_CHANNELS,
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
      ERROR_MESSAGES.PLEASE_WAIT_30_SECONDS_BEFORE_SENDING_ANOTHER_TEST_ALERT_TO_THIS_RECIPIENT,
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
    variables: {
      recipient: destination,
      staff_name: `${context.user.firstName} ${context.user.lastName}`,
      timestamp: new Date().toISOString(),
    },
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
