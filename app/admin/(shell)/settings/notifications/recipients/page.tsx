import { PageHeader } from '@/components/admin/PageHeader';
import { RecipientsClient } from '@/components/admin/settings/RecipientsClient';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { db } from '@/db';
import { notificationRecipients } from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';
import { toRecipientDTO } from '@/lib/notifications/recipients';

export const metadata = {
  title: 'Alert Recipients | Admin',
};

export default async function NotificationRecipientsPage() {
  await requireAdminPage('settings.hotel.manage');

  const rows = await db.select().from(notificationRecipients);
  const initialRecipients = rows.map(toRecipientDTO);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Recipients"
        description="Configure staff recipients for booking alerts, enquiries and system notices."
      />

      <SettingsNav />

      <RecipientsClient initialRecipients={initialRecipients} />
    </div>
  );
}
