import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { notificationRequest } from '@/lib/notifications/client';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string; channel: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  const { key, channel } = await params;
  const definition = getTemplateRegistryEntry(key);
  if (!definition || channel !== 'email')
    return apiFail(404, ERROR_MESSAGES.UNKNOWN_NOTIFICATION_TEMPLATE);
  try {
    const remote = await notificationRequest(
      `/templates/${encodeURIComponent(definition.templateCode)}?type=EMAIL`,
    );
    return apiOk({ definition, remote }, { noCache: true });
  } catch {
    return apiFail(
      503,
      ERROR_MESSAGES.TEMPLATE_UNAVAILABLE_FROM_THE_NOTIFICATION_SERVICE,
    );
  }
}
