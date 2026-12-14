import Link from 'next/link';
import {
  ArrowRight,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Sparkles,
  Users,
} from 'lucide-react';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { PageHeader } from '@/components/admin/PageHeader';
import { Card } from '@/components/ui/card';
import { requireAdminPage } from '@/lib/auth/guards';
import { getAdminContentHubSummary } from '@/lib/db/repositories/content.repo';

export const metadata = {
  title: 'Content Management | Admin',
};

export default async function ContentHubPage() {
  await requireAdminPage('content.manage');

  const stats = await getAdminContentHubSummary();

  const cards = [
    {
      title: 'Site Pages',
      description: 'Page copy, images, search metadata, and publishing status.',
      counts: `${stats.pages.published} published • ${stats.pages.draft} draft`,
      lastUpdated: stats.pages.lastUpdatedAt,
      href: '/admin/content/pages',
      icon: FileText,
    },
    {
      title: 'Facilities',
      description: 'Property facilities featured on the public site.',
      counts: `${stats.facilities.published} published • ${stats.facilities.draft} draft`,
      lastUpdated: stats.facilities.lastUpdatedAt,
      href: '/admin/content/facilities',
      icon: Sparkles,
    },
    {
      title: 'Photo Gallery',
      description:
        'Public photo library categorized by rooms, facilities, exterior, and surroundings.',
      counts: `${stats.gallery.published} published • ${stats.gallery.draft} draft (${stats.gallery.total} total)`,
      lastUpdated: stats.gallery.lastUpdatedAt,
      href: '/admin/content/gallery',
      icon: ImageIcon,
    },
    {
      title: 'Guest Testimonials',
      description:
        'Verified guest reviews, ratings, stay types and home page featured carousel.',
      counts: `${stats.testimonials.published} published • ${stats.testimonials.draft} draft`,
      lastUpdated: stats.testimonials.lastUpdatedAt,
      href: '/admin/content/testimonials',
      icon: MessageSquare,
    },
    {
      title: 'Frequently Asked Questions',
      description:
        'Categorized arrival, payment, amenities, and policy answers for the Contact page.',
      counts: `${stats.faqs.published} published • ${stats.faqs.draft} draft`,
      lastUpdated: stats.faqs.lastUpdatedAt,
      href: '/admin/content/faqs',
      icon: HelpCircle,
    },
    {
      title: 'Team Members',
      description:
        'Key hotel leadership, management, and hospitality staff on the About page.',
      counts: `${stats.team.published} published • ${stats.team.draft} draft`,
      lastUpdated: stats.team.lastUpdatedAt,
      href: '/admin/content/team',
      icon: Users,
    },
    {
      title: 'Nearby Attractions',
      description:
        'Points of interest, business districts, and landmarks around the hotel.',
      counts: `${stats.attractions.total} attraction(s) listed`,
      lastUpdated: stats.attractions.lastUpdatedAt,
      href: '/admin/content/attractions',
      icon: MapPin,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Content Management" />

      <ContentNav />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.href}
              href={c.href}
              className="group block focus-visible:outline-none"
            >
              <Card className="flex h-full flex-col justify-between rounded-card border-line bg-card p-5 transition-all group-hover:border-primary/40 group-hover:shadow-raised">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="rounded-md bg-primary/10 p-2 text-brand-ink">
                      <Icon className="size-5" />
                    </div>
                    <span className="flex items-center gap-1 text-caption font-semibold text-muted-foreground transition-colors group-hover:text-brand-ink">
                      Manage <ArrowRight className="size-3.5" />
                    </span>
                  </div>

                  <div>
                    <h3 className="text-small font-semibold text-ink transition-colors group-hover:text-brand-ink">
                      {c.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-caption leading-relaxed text-muted-foreground">
                      {c.description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-3 text-caption text-muted-foreground">
                  <span className="font-semibold text-ink">{c.counts}</span>
                  {c.lastUpdated && (
                    <span>
                      Updated{' '}
                      {new Date(c.lastUpdated).toLocaleDateString('en-GB')}
                    </span>
                  )}
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
