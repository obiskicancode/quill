import Link from 'next/link';

import { PageHeader } from '@/components/admin/PageHeader';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { requireAdminPage } from '@/lib/auth/guards';
import { notificationServiceConfigured } from '@/lib/notifications/client';
import { listTemplateRegistry } from '@/lib/notifications/registry';

export const dynamic = 'force-dynamic';
export default async function NotificationTemplatesPage() {
  await requireAdminPage('settings.hotel.manage');
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Email templates and delivery are managed by the notification service."
      />
      <SettingsNav />
      <p>
        {notificationServiceConfigured()
          ? 'Notification service configured. Use a test email to verify delivery.'
          : ERROR_MESSAGES.NOTIFICATION_SERVICE_SETUP_IS_REQUIRED_CONTACT_YOUR_DEPLOYMENT_ADMINISTRATOR}
      </p>
      <p>
        Email is supported. WhatsApp messages are composed and sent manually;
        SMS is unavailable.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {listTemplateRegistry().map((definition) => (
          <Link
            className="rounded-card border border-line p-4"
            key={definition.key}
            href={`/admin/settings/notifications/templates/${definition.key}/email`}
          >
            <p className="font-semibold">{definition.name}</p>
            <p className="font-mono text-small">{definition.templateCode}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
