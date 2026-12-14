import { PageHeader } from '@/components/admin/PageHeader';
import { RecipientsClient } from '@/components/admin/settings/RecipientsClient';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { requireAdminPage } from '@/lib/auth/guards';
import { listNotificationRecipients } from '@/lib/db/repositories/notifications.repo';
import { toRecipientDTO } from '@/lib/notifications/recipients';

export const metadata = {
  title: 'Alert Recipients | Admin',
};

export default async function NotificationRecipientsPage() {
  await requireAdminPage('settings.hotel.manage');

  const rows = await listNotificationRecipients();
  const initialRecipients = rows.map(toRecipientDTO);

  return (
    <div className="space-y-6">
      <PageHeader title="Notification Recipients" />

      <SettingsNav />

      <RecipientsClient initialRecipients={initialRecipients} />
    </div>
  );
}
