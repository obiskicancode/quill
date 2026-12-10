'use client';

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

import { SectionNav } from '@/components/admin/SectionNav';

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
  return <SectionNav label="Settings sections" items={NAV_ITEMS} />;
}
