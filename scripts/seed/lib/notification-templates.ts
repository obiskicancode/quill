import type { NewNotificationTemplate } from '@/db/types';
import { TEMPLATE_REGISTRY } from '@/lib/notifications/registry';

/** Current transactional templates; bootstrap inserts missing keys without replacing edits. */
export const DEFAULT_NOTIFICATION_TEMPLATES: NewNotificationTemplate[] = [
  ...Object.values(TEMPLATE_REGISTRY).map((template) => ({
    key: template.key,
    name: template.name,
    channel: template.channel,
    subject: template.defaultSubject ?? null,
    body: template.defaultBody,
    variables: template.allowedPlaceholders,
    isActive: true,
  })),
];
