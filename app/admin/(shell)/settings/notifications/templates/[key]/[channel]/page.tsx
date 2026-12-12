import { notFound } from 'next/navigation';

import { PageHeader } from '@/components/admin/PageHeader';
import { NotificationTemplateEditor } from '@/components/admin/settings/NotificationTemplateEditor';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { requireAdminPage } from '@/lib/auth/guards';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';
import {
  canManageDnsTemplates,
  getDnsEmailTemplate,
  type DnsTemplate,
} from '@/lib/notifications/templates';

export const dynamic = 'force-dynamic';
export default async function NotificationTemplatePage({
  params,
}: {
  params: Promise<{ key: string; channel: string }>;
}) {
  await requireAdminPage('settings.hotel.manage');
  const { key, channel } = await params;
  const definition = getTemplateRegistryEntry(key);
  if (!definition || channel !== 'email') notFound();

  let template: DnsTemplate | null | undefined;
  try {
    template = await getDnsEmailTemplate(definition.templateCode);
  } catch {
    template = undefined;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={definition.name}
        description="Edit the email wording and HTML. Keep the existing variables unchanged."
      />
      <SettingsNav />
      <p>
        Template code: <code>{definition.templateCode}</code>
      </p>
      <p>
        Available variables:{' '}
        {definition.allowedPlaceholders
          .map((value) => `{{${value}}}`)
          .join(', ')}
      </p>
      {template === undefined ? (
        <p role="alert">
          Could not load this template from DNS. Reload to try again.
        </p>
      ) : template === null ? (
        <p>This template has not been provisioned in DNS.</p>
      ) : (
        <NotificationTemplateEditor
          templateKey={key}
          initialTemplate={template}
          editable={canManageDnsTemplates()}
        />
      )}
    </div>
  );
}
