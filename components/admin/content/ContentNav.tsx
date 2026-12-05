'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FileText,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  MapPin,
  MessageSquare,
  Sparkles,
  Users,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/admin/content', label: 'Overview', icon: LayoutGrid, exact: true },
  { href: '/admin/content/pages', label: 'Pages', icon: FileText },
  { href: '/admin/content/facilities', label: 'Facilities', icon: Sparkles },
  { href: '/admin/content/gallery', label: 'Gallery', icon: ImageIcon },
  {
    href: '/admin/content/testimonials',
    label: 'Testimonials',
    icon: MessageSquare,
  },
  { href: '/admin/content/faqs', label: 'FAQs', icon: HelpCircle },
  { href: '/admin/content/team', label: 'Team', icon: Users },
  { href: '/admin/content/attractions', label: 'Attractions', icon: MapPin },
];

export function ContentNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Content navigation"
      className="scrollbar-hidden flex items-center gap-1.5 overflow-x-auto rounded-card border border-line bg-card/60 p-1.5 shadow-2xs"
    >
      {NAV_ITEMS.map((item) => {
        const isActive = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex min-h-10 items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none ${
              isActive
                ? 'bg-brand text-white shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-ink'
            }`}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
