import { z } from 'zod';

import { config } from '@/config';
import {
  notificationApiBase,
  NotificationServiceError,
} from '@/lib/notifications/client';
import { sameTemplateTags } from '@/lib/notifications/template-variables';

const dnsTemplate = z.object({
  id: z.uuid(),
  application_id: z.uuid(),
  name: z.string(),
  type: z.enum(['EMAIL', 'PUSH']),
  subject: z.string(),
  body: z.string(),
  version: z.number().int().positive(),
});

export type DnsTemplate = z.infer<typeof dnsTemplate>;

export class TemplateVariablesChangedError extends Error {
  constructor() {
    super(
      'Keep the existing template variables unchanged in the subject and body.',
    );
  }
}

export function canManageDnsTemplates() {
  const key = config.NOTIFICATIONS.MANAGEMENT_API_KEY?.trim();
  return Boolean(notificationApiBase() && key && !key.startsWith('replace-'));
}

async function templateRequest(
  path: string,
  method = 'GET',
  input?: object,
  management = method !== 'GET',
) {
  const base = notificationApiBase();
  const key = (
    management
      ? config.NOTIFICATIONS.MANAGEMENT_API_KEY
      : config.NOTIFICATIONS.API_KEY
  )?.trim();
  if (!base || !key || key.startsWith('replace-')) {
    throw new NotificationServiceError(503);
  }
  const response = await fetch(base + path, {
    method,
    headers: {
      'X-API-Key': key,
      ...(input && { 'Content-Type': 'application/json' }),
    },
    body: input ? JSON.stringify(input) : undefined,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new NotificationServiceError(response.status);
  }
  return z.object({ data: z.unknown() }).parse(await response.json()).data;
}

function emailTemplate(data: unknown, code: string) {
  const template = dnsTemplate.parse(data);
  if (
    template.application_id !== config.NOTIFICATIONS.APPLICATION_ID ||
    template.name !== code ||
    template.type !== 'EMAIL'
  ) {
    throw new NotificationServiceError(502);
  }
  return template;
}

export async function getDnsEmailTemplate(code: string) {
  try {
    return emailTemplate(
      await templateRequest(
        `/templates/${encodeURIComponent(code)}?type=EMAIL`,
      ),
      code,
    );
  } catch (error) {
    if (error instanceof NotificationServiceError && error.status === 404)
      return null;
    throw error;
  }
}

export async function listDnsEmailTemplates() {
  const { templates } = z
    .object({ templates: z.array(dnsTemplate) })
    .parse(await templateRequest('/templates'));
  const latestByCode = new Map<string, DnsTemplate>();
  for (const template of templates) {
    if (
      template.type === 'EMAIL' &&
      template.application_id === config.NOTIFICATIONS.APPLICATION_ID &&
      template.version > (latestByCode.get(template.name)?.version ?? 0)
    ) {
      latestByCode.set(template.name, template);
    }
  }
  return latestByCode;
}

export async function saveDnsEmailTemplate(
  code: string,
  input: { subject: string; body: string; expectedId: string },
) {
  const current = await getDnsEmailTemplate(code);
  if (!current || current.id !== input.expectedId) {
    throw new NotificationServiceError(409);
  }
  const { subject, body } = input;
  if (
    !sameTemplateTags(current.subject, subject) ||
    !sameTemplateTags(current.body, body)
  ) {
    throw new TemplateVariablesChangedError();
  }
  if (current.subject === subject && current.body === body) return current;

  const identity = z
    .object({ id: z.uuid() })
    .parse(await templateRequest('/applications/me', 'GET', undefined, true));
  if (identity.id !== config.NOTIFICATIONS.APPLICATION_ID) {
    throw new NotificationServiceError(403);
  }

  return emailTemplate(
    await templateRequest(`/templates/${current.id}`, 'PATCH', {
      subject,
      body,
    }),
    code,
  );
}
