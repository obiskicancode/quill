import { guardAdminApi } from '@/lib/auth/guards';
import { listNotificationTemplatesWithEditors } from '@/lib/db/repositories/notifications.repo';
import { apiOk } from '@/lib/http/envelope';
import { listTemplateRegistry } from '@/lib/notifications/registry';
import type { NotificationTemplateViewItem } from '@/types/settings-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  // Retrieve customized templates from database joined with staff_users
  const customRows = await listNotificationTemplatesWithEditors();

  const customMap = new Map<string, (typeof customRows)[number]>();
  for (const row of customRows) {
    customMap.set(`${row.template.key}_${row.template.channel}`, row);
  }

  const registry = listTemplateRegistry();

  const result: NotificationTemplateViewItem[] = registry.map((reg) => {
    const custom = customMap.get(`${reg.key}_${reg.channel}`);
    if (custom) {
      return {
        id: custom.template.id,
        key: reg.key,
        name: reg.name,
        channel: reg.channel,
        group: reg.group,
        subject: custom.template.subject ?? reg.defaultSubject,
        body: custom.template.body ?? reg.defaultBody,
        isCustomized: true,
        isActive: custom.template.isActive,
        isMandatory: reg.isMandatory,
        updatedAt: custom.template.updatedAt
          ? new Date(custom.template.updatedAt).toISOString()
          : null,
        updatedByName: custom.staff?.firstName
          ? `${custom.staff.firstName} ${custom.staff.lastName}`
          : null,
      };
    }

    return {
      key: reg.key,
      name: reg.name,
      channel: reg.channel,
      group: reg.group,
      subject: reg.defaultSubject ?? null,
      body: reg.defaultBody,
      isCustomized: false,
      isActive: true,
      isMandatory: reg.isMandatory,
      updatedAt: null,
      updatedByName: null,
    };
  });

  return apiOk(result, { noCache: true });
}
