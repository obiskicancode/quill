'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface SectionNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

/** Route navigation: the longest matching path is the single current section. */
export function SectionNav({
  label,
  items,
}: {
  label: string;
  items: readonly SectionNavItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = items
    .filter(
      (item) =>
        pathname === item.href ||
        (!item.exact && pathname.startsWith(`${item.href}/`)),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <nav aria-label={label} className="min-w-0 border-b border-line pb-3">
      <div className="lg:hidden">
        <Select
          items={items.map(({ href, label }) => ({ value: href, label }))}
          value={active?.href ?? null}
          onValueChange={(href) => {
            if (href) router.push(href);
          }}
        >
          <SelectTrigger
            aria-label={label}
            className="min-h-11 w-full bg-card text-small"
          >
            <SelectValue placeholder="Choose a section" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.href} value={item.href}>
                <item.icon className="size-4" aria-hidden />
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ul className="hidden flex-wrap gap-1 lg:flex">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active?.href === item.href ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-control px-3 py-2 text-small font-medium transition-colors',
                active?.href === item.href
                  ? 'bg-ink text-paper'
                  : 'text-muted-foreground hover:bg-muted hover:text-ink',
              )}
            >
              <item.icon className="size-4 shrink-0" aria-hidden />
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
