import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';

import { AccountView } from '@/components/admin/account/AccountView';
import { PageHeader } from '@/components/admin/PageHeader';
import { requireAdminPage } from '@/lib/auth/guards';
import { isMfaPending } from '@/lib/auth/session';
import { toStaff } from '@/lib/db/mappers/staff.mapper';

export const metadata: Metadata = { title: 'Account' };

export default async function AdminAccountPage() {
  const context = await requireAdminPage(undefined, { allowPending: true });
  const pending = isMfaPending(context);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Account"
        description="Manage your profile, password, two-factor authentication and signed-in devices."
        actions={
          !pending ? (
            <Link
              href="/admin"
              className="inline-flex min-h-10 items-center gap-2 rounded-control border border-line px-3 text-small font-semibold hover:bg-ink/5"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Dashboard
            </Link>
          ) : undefined
        }
      />
      <AccountView
        staff={toStaff(context.user)}
        role={context.role}
        mfaPending={pending}
      />
    </div>
  );
}
