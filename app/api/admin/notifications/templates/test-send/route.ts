import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  createNotificationLog,
  hasRecentNotificationLog,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  let key: unknown;
  try {
    ({ key } = await request.json());
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_INPUT);
  }
  const definition = typeof key === 'string' && getTemplateRegistryEntry(key);
  if (!definition)
    return apiFail(404, ERROR_MESSAGES.UNKNOWN_NOTIFICATION_TEMPLATE);
  const recipient = guard.context.user.email;
  if (
    await hasRecentNotificationLog({
      recipient,
      after: new Date(Date.now() - 30_000),
    })
  )
    return apiFail(
      429,
      ERROR_MESSAGES.PLEASE_WAIT_30_SECONDS_BEFORE_SENDING_ANOTHER_TEST_EMAIL,
    );
  const log = await createNotificationLog({
    templateKey: definition.key,
    channel: 'email',
    recipient,
    variables: definition.sampleVariables,
    status: 'queued',
    providerResponse: { mode: 'test_send', staffId: guard.context.user.id },
  });
  return apiOk(
    {
      success: true,
      recipient,
      logId: log.id,
      status: 'queued',
      message: 'Template test queued to your verified staff address.',
    },
    { noCache: true },
  );
}
