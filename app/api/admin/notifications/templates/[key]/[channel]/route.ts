import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { NotificationServiceError } from '@/lib/notifications/client';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';
import {
  canManageDnsTemplates,
  getDnsEmailTemplate,
  saveDnsEmailTemplate,
  TemplateVariablesChangedError,
} from '@/lib/notifications/templates';

type RouteContext = { params: Promise<{ key: string; channel: string }> };
const noCache = { noCache: true };
const templateUpdate = z.strictObject({
  subject: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((value) => !/[\r\n]/.test(value)),
  body: z
    .string()
    .max(100_000)
    .refine((value) => value.trim().length > 0),
  expectedId: z.uuid(),
});

export async function GET(request: Request, { params }: RouteContext) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  const { key, channel } = await params;
  const definition = getTemplateRegistryEntry(key);
  if (!definition || channel !== 'email') {
    return apiFail(
      404,
      ERROR_MESSAGES.UNKNOWN_NOTIFICATION_TEMPLATE,
      undefined,
      noCache,
    );
  }
  try {
    const template = await getDnsEmailTemplate(definition.templateCode);
    return apiOk(
      { definition, remote: template && { data: template } },
      noCache,
    );
  } catch {
    return apiFail(
      503,
      ERROR_MESSAGES.TEMPLATE_UNAVAILABLE_FROM_THE_NOTIFICATION_SERVICE,
      undefined,
      noCache,
    );
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  const { key, channel } = await params;
  const definition = getTemplateRegistryEntry(key);
  if (!definition || channel !== 'email') {
    return apiFail(
      404,
      ERROR_MESSAGES.UNKNOWN_NOTIFICATION_TEMPLATE,
      undefined,
      noCache,
    );
  }
  const input = templateUpdate.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) {
    return apiFail(
      422,
      'Enter a single-line subject and an email body.',
      undefined,
      noCache,
    );
  }
  if (!canManageDnsTemplates()) {
    return apiFail(
      503,
      'Configure the DNS management key to edit templates.',
      undefined,
      noCache,
    );
  }
  try {
    return apiOk(
      await saveDnsEmailTemplate(definition.templateCode, input.data),
      noCache,
    );
  } catch (error) {
    if (error instanceof TemplateVariablesChangedError) {
      return apiFail(422, error.message, undefined, noCache);
    }
    if (error instanceof NotificationServiceError && error.status === 409) {
      return apiFail(
        409,
        'This template changed in DNS. Reload it before saving.',
        undefined,
        noCache,
      );
    }
    return apiFail(
      502,
      'DNS could not save this template. Reload to verify the latest version.',
      undefined,
      noCache,
    );
  }
}
