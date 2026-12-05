import { guardAdminApi } from '@/lib/auth/guards';
import {
  createNotificationLog,
  hasRecentNotificationLog,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  getTemplateRegistryEntry,
  resolvePlaceholders,
  validateTemplateVariables,
} from '@/lib/notifications/registry';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  let body: { key?: string; subject?: string; body?: string } = {};
  try {
    body = await request.json();
  } catch {
    return apiFail(400, 'Invalid JSON input', undefined, { noCache: true });
  }

  const { key, subject, body: templateBody } = body;
  if (!key || !templateBody) {
    return apiFail(400, 'Template key and body are required', undefined, {
      noCache: true,
    });
  }

  const reg = getTemplateRegistryEntry(key);
  if (!reg) {
    return apiFail(404, `Template key "${key}" not found`, undefined, {
      noCache: true,
    });
  }

  // Rate limit: maximum 1 test email every 30 seconds per staff member
  const thirtySecondsAgo = new Date(Date.now() - 30 * 1000);
  const recent = await hasRecentNotificationLog({
    recipient: context.user.email,
    templateKey: 'test_email',
    after: thirtySecondsAgo,
  });

  if (recent) {
    return apiFail(
      429,
      'Please wait 30 seconds before sending another test email.',
      undefined,
      {
        noCache: true,
      },
    );
  }

  const validation = validateTemplateVariables(key, templateBody, subject);
  if (!validation.valid) {
    return apiFail(
      400,
      validation.errors[0] || 'Invalid template variables',
      undefined,
      {
        noCache: true,
      },
    );
  }

  const resolvedSubject = `[TEST] ${subject ? resolvePlaceholders(subject, reg.sampleVariables) : reg.name}`;
  const resolvedBody = resolvePlaceholders(templateBody, reg.sampleVariables);

  // Record test email log
  const log = await createNotificationLog({
    templateKey: 'test_email',
    channel: 'email',
    recipient: context.user.email,
    subject: resolvedSubject,
    body: resolvedBody,
    status: 'queued',
    providerResponse: {
      mode: 'test_send',
      staffId: context.user.id,
      originalKey: key,
    },
  });

  return apiOk(
    {
      success: true,
      recipient: context.user.email,
      logId: log.id,
      status: 'queued',
      message: `Test email queued to your verified staff address (${context.user.email}).`,
    },
    { noCache: true },
  );
}
