import type { ReactNode } from 'react';

import { requireAdminPage } from '@/lib/auth/guards';

export default async function ContentLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdminPage('content.manage');
  return children;
}
