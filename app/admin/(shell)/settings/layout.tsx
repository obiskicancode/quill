import type { ReactNode } from 'react';

import { requireAdminPage } from '@/lib/auth/guards';

export default async function SettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdminPage('settings.hotel.manage');
  return children;
}
