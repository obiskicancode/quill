import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  getNotificationLogById,
  queueNotificationLogRetry,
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

  const log = await getNotificationLogById(id);

  if (!log) {
    return apiFail(
      404,
      ERROR_MESSAGES.NOTIFICATION_LOG_ENTRY_NOT_FOUND,
      undefined,
      {
        noCache: true,
      },
    );
  }

  // Idempotent: Never resend if already succeeded
  if (log.status === 'sent') {
    return apiOk(
      {
        success: true,
        alreadySent: true,
        message: 'This notification has already been successfully sent.',
      },
      { noCache: true },
    );
  }

  // Atomically claim and mark queued for immediate re-attempt
  const updated = await queueNotificationLogRetry(id, {
    actorId: guard.context.user.id,
    actorRole: guard.context.user.role,
  });

  if (!updated) {
    return apiFail(
      409,
      ERROR_MESSAGES.NOTIFICATION_COULD_NOT_BE_QUEUED_FOR_RETRY,
      undefined,
      {
        noCache: true,
      },
    );
  }

  return apiOk(
    {
      success: true,
      id: updated.id,
      status: 'queued',
      attempts: updated.attempts,
      message: 'Notification successfully re-queued for delivery.',
    },
    { noCache: true },
  );
}
