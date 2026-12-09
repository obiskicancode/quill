'use client';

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

import { SectionNav } from '@/components/admin/SectionNav';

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
  return <SectionNav label="Content navigation" items={NAV_ITEMS} />;
}
