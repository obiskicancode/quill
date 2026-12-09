import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { queueFailedNotificationLogs } from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: {
    templateKey?: string;
    channel?: 'email' | 'whatsapp' | 'sms';
    startDate?: string;
    endDate?: string;
  } = {};

  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const { eligibleCount, retriedCount } = await queueFailedNotificationLogs(
    {
      templateKey: body.templateKey,
      channel: body.channel,
      startDate: body.startDate ? new Date(body.startDate) : undefined,
      endDate: body.endDate ? new Date(body.endDate) : undefined,
    },
    { actorId: guard.context.user.id, actorRole: guard.context.user.role },
  );

  if (eligibleCount === 0) {
    return apiOk(
      {
        retriedCount: 0,
        skippedCount: 0,
        message:
          ERROR_MESSAGES.NO_RETRY_ELIGIBLE_FAILED_NOTIFICATIONS_FOUND_MATCHING_CURRENT_FILTERS,
      },
      { noCache: true },
    );
  }

  return apiOk(
    {
      retriedCount,
      skippedCount: eligibleCount - retriedCount,
      message: `Successfully re-queued ${retriedCount} notification(s) for delivery.`,
    },
    { noCache: true },
  );
}
