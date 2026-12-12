import { PageHeader } from '@/components/admin/PageHeader';
import { PaymentsClient } from '@/components/admin/payments/PaymentsClient';
import { requireAdminPage } from '@/lib/auth/guards';

export const metadata = {
  title: 'Payments & Reconciliation | Admin',
};

export default async function AdminPaymentsPage() {
  const context = await requireAdminPage('payments.view');

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" />
      <PaymentsClient isOwner={context.role === 'owner'} />
    </div>
  );
}
