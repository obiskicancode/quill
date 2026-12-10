import Link from 'next/link';
import { desc } from 'drizzle-orm';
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
import { db } from '@/db';
import {
  facilities,
  faqs,
  galleryImages,
  nearbyAttractions,
  sitePages,
  teamMembers,
  testimonials,
} from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';

export const metadata = {
  title: 'Content Management | Admin',
};

async function getContentHubStats() {
  const [
    pagesRows,
    facRows,
    galleryRows,
    testRows,
    faqRows,
    teamRows,
    attrRows,
  ] = await Promise.all([
    db
      .select({ status: sitePages.status, updatedAt: sitePages.updatedAt })
      .from(sitePages)
      .orderBy(desc(sitePages.updatedAt)),
    db
      .select({
        isActive: facilities.isActive,
        updatedAt: facilities.updatedAt,
      })
      .from(facilities)
      .orderBy(desc(facilities.updatedAt)),
    db
      .select({
        isActive: galleryImages.isActive,
        updatedAt: galleryImages.updatedAt,
      })
      .from(galleryImages)
      .orderBy(desc(galleryImages.updatedAt)),
    db
      .select({
        isActive: testimonials.isActive,
        updatedAt: testimonials.updatedAt,
      })
      .from(testimonials)
      .orderBy(desc(testimonials.updatedAt)),
    db
      .select({ isActive: faqs.isActive, updatedAt: faqs.updatedAt })
      .from(faqs)
      .orderBy(desc(faqs.updatedAt)),
    db
      .select({
        isActive: teamMembers.isActive,
        updatedAt: teamMembers.updatedAt,
      })
      .from(teamMembers)
      .orderBy(desc(teamMembers.updatedAt)),
    db
      .select({
        isActive: nearbyAttractions.isActive,
        updatedAt: nearbyAttractions.updatedAt,
      })
      .from(nearbyAttractions)
      .orderBy(desc(nearbyAttractions.updatedAt)),
  ]);

  return {
    pages: {
      published: pagesRows.filter((p) => p.status === 'published').length,
      draft: pagesRows.filter((p) => p.status === 'draft').length,
      lastUpdatedAt: pagesRows[0]?.updatedAt
        ? new Date(pagesRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
    facilities: {
      published: facRows.filter((f) => f.isActive).length,
      draft: facRows.filter((f) => !f.isActive).length,
      lastUpdatedAt: facRows[0]?.updatedAt
        ? new Date(facRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
    gallery: {
      published: galleryRows.filter((g) => g.isActive).length,
      draft: galleryRows.filter((g) => !g.isActive).length,
      total: galleryRows.length,
      lastUpdatedAt: galleryRows[0]?.updatedAt
        ? new Date(galleryRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
    testimonials: {
      published: testRows.filter((t) => t.isActive).length,
      draft: testRows.filter((t) => !t.isActive).length,
      lastUpdatedAt: testRows[0]?.updatedAt
        ? new Date(testRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
    faqs: {
      published: faqRows.filter((f) => f.isActive).length,
      draft: faqRows.filter((f) => !f.isActive).length,
      lastUpdatedAt: faqRows[0]?.updatedAt
        ? new Date(faqRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
    team: {
      published: teamRows.filter((t) => t.isActive).length,
      draft: teamRows.filter((t) => !t.isActive).length,
      lastUpdatedAt: teamRows[0]?.updatedAt
        ? new Date(teamRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
    attractions: {
      total: attrRows.length,
      lastUpdatedAt: attrRows[0]?.updatedAt
        ? new Date(attrRows[0].updatedAt).toLocaleDateString('en-GB')
        : 'Never',
    },
  };
}

export default async function ContentHubPage() {
  await requireAdminPage('content.manage');

  const stats = await getContentHubStats();

  const cards = [
    {
      title: 'Site Pages',
      description:
        'Fixed public pages: Home, About, Terms, Privacy, Cancellation, and House Rules.',
      counts: `${stats.pages.published} published • ${stats.pages.draft} draft`,
      lastUpdated: `Updated ${stats.pages.lastUpdatedAt}`,
      href: '/admin/content/pages',
      icon: FileText,
    },
    {
      title: 'Facilities & Amenities',
      description:
        'Hotel amenities: Swimming Pool, Fitness Centre, Dining Lounge, Conference Rooms.',
      counts: `${stats.facilities.published} published • ${stats.facilities.draft} draft`,
      lastUpdated: `Updated ${stats.facilities.lastUpdatedAt}`,
      href: '/admin/content/facilities',
      icon: Sparkles,
    },
    {
      title: 'Photo Gallery',
      description:
        'Public photo library categorized by rooms, facilities, exterior, and surroundings.',
      counts: `${stats.gallery.published} published • ${stats.gallery.draft} draft (${stats.gallery.total} total)`,
      lastUpdated: `Updated ${stats.gallery.lastUpdatedAt}`,
      href: '/admin/content/gallery',
      icon: ImageIcon,
    },
    {
      title: 'Guest Testimonials',
      description:
        'Verified guest reviews, ratings, stay types and home page featured carousel.',
      counts: `${stats.testimonials.published} published • ${stats.testimonials.draft} draft`,
      lastUpdated: `Updated ${stats.testimonials.lastUpdatedAt}`,
      href: '/admin/content/testimonials',
      icon: MessageSquare,
    },
    {
      title: 'Frequently Asked Questions',
      description:
        'Categorized arrival, payment, amenities, and policy answers for the Contact page.',
      counts: `${stats.faqs.published} published • ${stats.faqs.draft} draft`,
      lastUpdated: `Updated ${stats.faqs.lastUpdatedAt}`,
      href: '/admin/content/faqs',
      icon: HelpCircle,
    },
    {
      title: 'Team Members',
      description:
        'Key hotel leadership, management, and hospitality staff on the About page.',
      counts: `${stats.team.published} published • ${stats.team.draft} draft`,
      lastUpdated: `Updated ${stats.team.lastUpdatedAt}`,
      href: '/admin/content/team',
      icon: Users,
    },
    {
      title: 'Nearby Attractions',
      description:
        'Points of interest, business districts, and landmarks around the hotel.',
      counts: `${stats.attractions.total} attraction(s) listed`,
      lastUpdated: `Updated ${stats.attractions.lastUpdatedAt}`,
      href: '/admin/content/attractions',
      icon: MapPin,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content Management"
        description="Edit public website pages, photo library, hotel facilities, guest testimonials, and team profiles."
      />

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
                  <span>{c.lastUpdated}</span>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
