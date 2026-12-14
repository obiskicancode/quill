import { PageHeader } from '@/components/admin/PageHeader';
import { DeliveryLogClient } from '@/components/admin/settings/DeliveryLogClient';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { requireAdminPage } from '@/lib/auth/guards';
import { getAdminDeliveryLog } from '@/lib/notifications/admin-delivery-log';

export const metadata = {
  title: 'Delivery Log | Admin',
};

export default async function NotificationDeliveryLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage('settings.hotel.manage');

  const params = await searchParams;
  const { items, pagination } = await getAdminDeliveryLog((key) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Notification Delivery Log" />

      <SettingsNav />

      <DeliveryLogClient logs={items} pagination={pagination} />
    </div>
  );
}
