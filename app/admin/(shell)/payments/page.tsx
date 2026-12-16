import { PageHeader } from '@/components/admin/PageHeader';
import { PaymentsClient } from '@/components/admin/payments/PaymentsClient';
import { requireAdminPage } from '@/lib/auth/guards';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';

export const metadata = {
  title: 'Payments & Reconciliation | Admin',
};

export default async function AdminPaymentsPage() {
  const context = await requireAdminPage('payments.view');
  const settings = await getHotelSettings();

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" />
      <PaymentsClient
        actorId={context.user.id}
        isOwner={context.role === 'owner'}
        timeZone={settings?.timezone}
      />
    </div>
  );
}
