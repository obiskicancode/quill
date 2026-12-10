import { notFound } from 'next/navigation';
import { z } from 'zod';

import { PageHeader } from '@/components/admin/PageHeader';
import { NotificationTestButton } from '@/components/admin/settings/NotificationTestButton';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { requireAdminPage } from '@/lib/auth/guards';
import { notificationRequest } from '@/lib/notifications/client';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';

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
  let remote: { subject: string; body: string; version: number } | undefined;
  try {
    const response = await notificationRequest(
      `/templates/${encodeURIComponent(definition.templateCode)}?type=EMAIL`,
    );
    remote = z
      .object({
        data: z.object({
          subject: z.string(),
          body: z.string(),
          version: z.number(),
        }),
      })
      .parse(response).data;
  } catch {
    /* Setup errors are displayed without substituting local content. */
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title={definition.name}
        description="Edit this template in the notification service. Changes apply to newly accepted messages."
      />
      <SettingsNav />
      <p>
        Template code: <code>{definition.templateCode}</code>
      </p>
      <p>Available variables: {definition.allowedPlaceholders.join(', ')}</p>
      {remote ? (
        <>
          <p>Version: {remote.version}</p>
          <p>{remote.subject}</p>
          <pre className="overflow-auto rounded-card border border-line p-4 whitespace-pre-wrap">
            {remote.body}
          </pre>
        </>
      ) : (
        <p>
          {
            ERROR_MESSAGES.TEMPLATE_UNAVAILABLE_COMPLETE_THE_NOTIFICATION_SERVICE_SETUP_AND_CREATE_THIS_TEMPLATE
          }
        </p>
      )}
      <NotificationTestButton templateKey={key} />
    </div>
  );
}
