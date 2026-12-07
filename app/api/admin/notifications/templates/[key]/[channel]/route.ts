import { guardAdminApi } from '@/lib/auth/guards';
import {
  getNotificationTemplateByKeyAndChannel,
  saveNotificationTemplateOverride,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  getTemplateRegistryEntry,
  validateTemplateVariables,
} from '@/lib/notifications/registry';
import { TemplateEditInputSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string; channel: string }> },
) {
  const { key, channel } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const reg = getTemplateRegistryEntry(key);
  if (!reg || reg.channel !== channel) {
    return apiFail(
      404,
      `Template not found for key "${key}" and channel "${channel}"`,
      undefined,
      {
        noCache: true,
      },
    );
  }

  const custom = await getNotificationTemplateByKeyAndChannel(
    key,
    channel as 'email' | 'whatsapp' | 'sms',
  );

  return apiOk(
    {
      key: reg.key,
      name: reg.name,
      channel: reg.channel,
      group: reg.group,
      isMandatory: reg.isMandatory,
      allowedPlaceholders: reg.allowedPlaceholders,
      requiredPlaceholders: reg.requiredPlaceholders,
      sampleVariables: reg.sampleVariables,
      defaultSubject: reg.defaultSubject,
      defaultBody: reg.defaultBody,
      currentSubject: custom?.subject ?? reg.defaultSubject,
      currentBody: custom?.body ?? reg.defaultBody,
      isActive: custom ? custom.isActive : true,
      isCustomized: Boolean(custom),
      updatedAt: custom?.updatedAt
        ? new Date(custom.updatedAt).toISOString()
        : null,
    },
    { noCache: true },
  );
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ key: string; channel: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { key, channel } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  const reg = getTemplateRegistryEntry(key);
  if (!reg || reg.channel !== channel) {
    return apiFail(404, `Template key "${key}" is not registered`, undefined, {
      noCache: true,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, 'Invalid JSON payload', undefined, { noCache: true });
  }

  const parsed = TemplateEditInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || 'Validation error',
      {
        errors: parsed.error.format(),
      },
      { noCache: true },
    );
  }

  // Mandatory templates cannot be deactivated
  if (reg.isMandatory && parsed.data.isActive === false) {
    return apiFail(
      400,
      `The "${reg.name}" notification is mandatory and cannot be disabled.`,
      undefined,
      { noCache: true },
    );
  }

  // Validate placeholder constraints
  const validation = validateTemplateVariables(
    key,
    parsed.data.body,
    parsed.data.subject,
  );
  if (!validation.valid) {
    return apiFail(
      400,
      validation.errors[0] || 'Template validation failed',
      {
        errors: validation.errors,
      },
      { noCache: true },
    );
  }

  const updated = await saveNotificationTemplateOverride({
    key,
    name: reg.name,
    channel: channel as 'email' | 'whatsapp' | 'sms',
    subject: parsed.data.subject ?? null,
    body: parsed.data.body,
    isActive: parsed.data.isActive,
    updatedBy: context.user.id,
  });

  return apiOk(updated, { noCache: true });
}
