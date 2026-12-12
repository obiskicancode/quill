import Link from 'next/link';

import { PageHeader } from '@/components/admin/PageHeader';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { requireAdminPage } from '@/lib/auth/guards';
import { listTemplateRegistry } from '@/lib/notifications/registry';
import { listDnsEmailTemplates } from '@/lib/notifications/templates';

export const dynamic = 'force-dynamic';
export default async function NotificationTemplatesPage() {
  await requireAdminPage('settings.hotel.manage');
  const templates = await listDnsEmailTemplates().catch(() => null);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Edit the email templates Quill sends through DNS."
      />
      <SettingsNav />
      {templates === null && (
        <p role="alert">Could not load DNS templates. Reload to try again.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {listTemplateRegistry().map((definition) => {
          const template = templates?.get(definition.templateCode);
          return (
            <div
              className="rounded-card border border-line p-4"
              key={definition.key}
            >
              <p className="font-semibold">{definition.name}</p>
              {template && (
                <>
                  <p className="text-small">{template.subject}</p>
                  <p className="text-small text-muted-foreground">
                    DNS version {template.version}
                  </p>
                </>
              )}
              {templates !== null && !template && (
                <p className="text-small">Missing in DNS</p>
              )}
              {(template || templates === null) && (
                <Link
                  className="mt-2 inline-block text-small font-medium underline"
                  href={`/admin/settings/notifications/templates/${definition.key}/email`}
                  aria-label={`Edit ${definition.name} template`}
                >
                  Edit template
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
