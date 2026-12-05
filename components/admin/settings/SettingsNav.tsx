'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from 'cn';
import {
  Bell,
  Building,
  CreditCard,
  FileText,
  Globe,
  MapPin,
  Percent,
  ShieldAlert,
  Sliders,
} from 'lucide-react';

interface NavItem {
  href: string;
  label: string;
  icon: typeof Building;
  ownerOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin/settings', label: 'Overview & Checklist', icon: Sliders },
  { href: '/admin/settings/general', label: 'General details', icon: Building },
  {
    href: '/admin/settings/contact',
    label: 'Contact & Location',
    icon: MapPin,
  },
  { href: '/admin/settings/stay-rules', label: 'Stay rules', icon: FileText },
  { href: '/admin/settings/pricing', label: 'Pricing & Tax', icon: Percent },
  {
    href: '/admin/settings/payments',
    label: 'Payments & Accounts',
    icon: CreditCard,
  },
  {
    href: '/admin/settings/cancellation',
    label: 'Cancellation policy',
    icon: ShieldAlert,
  },
  {
    href: '/admin/settings/tracking',
    label: 'Tracking & Analytics',
    icon: Globe,
  },
  {
    href: '/admin/settings/notifications',
    label: 'Notification templates',
    icon: Bell,
  },
  {
    href: '/admin/settings/notifications/recipients',
    label: 'Recipients',
    icon: Bell,
  },
  {
    href: '/admin/settings/notifications/log',
    label: 'Delivery log',
    icon: Bell,
  },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Settings sections"
      className="no-scrollbar flex gap-2 overflow-x-auto border-b border-line pb-3 text-sm sm:flex-wrap"
    >
      {NAV_ITEMS.map((item) => {
        const isActive =
          item.href === '/admin/settings'
            ? pathname === '/admin/settings'
            : pathname.startsWith(item.href);

        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex min-h-11 shrink-0 items-center gap-2 rounded-control px-3.5 py-2 font-medium transition-colors',
              isActive
                ? 'bg-ink font-semibold text-paper shadow-xs'
                : 'text-muted-foreground hover:bg-ink/5 hover:text-ink',
            )}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
