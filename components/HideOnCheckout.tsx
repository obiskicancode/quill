'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export function HideOnCheckout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return [
    '/checkout',
    '/booking/confirmation',
    '/booking/manage',
    '/admin',
  ].some((p) => pathname.startsWith(p)) ? null : (
    <>{children}</>
  );
}
