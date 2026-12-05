import { guardAdminApi } from '@/lib/auth/guards';
import { deleteNotificationTemplateOverride } from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: { key?: string; channel?: string } = {};
  try {
    body = await request.json();
  } catch {
    return apiFail(400, 'Invalid JSON input', undefined, { noCache: true });
  }

  const { key, channel } = body;
  if (!key || !channel) {
    return apiFail(400, 'Key and channel are required', undefined, {
      noCache: true,
    });
  }

  const reg = getTemplateRegistryEntry(key);
  if (!reg || reg.channel !== channel) {
    return apiFail(404, `Template key "${key}" not found`, undefined, {
      noCache: true,
    });
  }

  // Delete custom override from database to restore code default
  await deleteNotificationTemplateOverride(
    key,
    channel as 'email' | 'whatsapp' | 'sms',
  );

  return apiOk(
    {
      success: true,
      key: reg.key,
      name: reg.name,
      channel: reg.channel,
      defaultSubject: reg.defaultSubject,
      defaultBody: reg.defaultBody,
      message: `Template "${reg.name}" has been reset to its built-in default.`,
    },
    { noCache: true },
  );
}
