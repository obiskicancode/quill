import { guardAdminApi } from '@/lib/auth/guards';
import {
  getNotificationLogById,
  queueNotificationLogRetry,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

const MAX_ATTEMPTS = 5;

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
    return apiFail(404, 'Notification log entry not found', undefined, {
      noCache: true,
    });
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

  // Capped at 5 attempts total
  if (log.attempts >= MAX_ATTEMPTS) {
    return apiFail(
      400,
      `Maximum retry limit reached (${MAX_ATTEMPTS} attempts). Please verify recipient details or send a new notification.`,
      undefined,
      { noCache: true },
    );
  }

  // Atomically claim and mark queued for immediate re-attempt
  const updated = await queueNotificationLogRetry(id, MAX_ATTEMPTS);

  if (!updated) {
    return apiFail(
      409,
      'Notification could not be queued for retry.',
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
