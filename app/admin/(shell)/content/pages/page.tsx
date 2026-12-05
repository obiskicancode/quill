import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import { Edit } from 'lucide-react';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { sitePageRevisions, sitePages, staffUsers } from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';

export const metadata = {
  title: 'Site Pages | Admin',
};

const FIXED_PAGE_DESCRIPTIONS: Record<string, string> = {
  home: 'Main landing page, hero intro, why choose us highlights, and reservation search.',
  about:
    'Hotel background, core hospitality values, expectations, and staff leadership.',
  terms:
    'Guest booking terms, reservation conditions, payment schedules and liability.',
  privacy:
    'Data protection policy aligned with the Nigeria Data Protection Act (NDPA 2023).',
  'cancellation-policy':
    'Cancellation windows, refund tiers, no-show rules, and processing timelines.',
  'house-rules':
    'Check-in/out clock times, noise regulations, pet rules, and smoking policy.',
};

async function getSitePagesList() {
  const pages = await db
    .select({
      id: sitePages.id,
      slug: sitePages.slug,
      title: sitePages.title,
      status: sitePages.status,
      updatedAt: sitePages.updatedAt,
    })
    .from(sitePages);

  const list = [];
  for (const page of pages) {
    const [latestRev] = await db
      .select({
        staff: {
          firstName: staffUsers.firstName,
          lastName: staffUsers.lastName,
        },
      })
      .from(sitePageRevisions)
      .leftJoin(staffUsers, eq(sitePageRevisions.editedBy, staffUsers.id))
      .where(eq(sitePageRevisions.pageId, page.id))
      .orderBy(desc(sitePageRevisions.createdAt))
      .limit(1);

    const editorName = latestRev?.staff
      ? `${latestRev.staff.firstName} ${latestRev.staff.lastName}`.trim()
      : null;

    list.push({
      ...page,
      description: FIXED_PAGE_DESCRIPTIONS[page.slug] || 'Site page content.',
      editorName,
    });
  }

  return list;
}

export default async function SitePagesListPage() {
  await requireAdminPage('content.manage');

  const pages = await getSitePagesList();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Site Pages"
        description="Edit public pages, structured section cards, SEO meta descriptions, and legal policies."
      />

      <ContentNav />

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="flex items-center justify-between border-b border-line bg-muted/40 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Fixed Site Pages ({pages.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Page URLs are fixed to ensure routing consistency with public
              guest links.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Page Title & Slug</th>
                <th className="px-5 py-3">Summary</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Last Updated</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pages.map((p) => {
                const isPublished = p.status === 'published';
                return (
                  <tr
                    key={p.id}
                    className="transition-colors hover:bg-muted/60"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-ink">{p.title}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        /{p.slug === 'home' ? '' : p.slug}
                      </div>
                    </td>

                    <td className="line-clamp-2 max-w-xs px-5 py-3.5 text-muted-foreground">
                      {p.description}
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          isPublished
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {isPublished ? 'Published' : 'Draft'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-muted-foreground">
                      <div>
                        {new Date(p.updatedAt).toLocaleDateString('en-GB')}
                      </div>
                      {p.editorName && (
                        <div className="mt-0.5 text-[11px] text-muted-foreground/80">
                          by {p.editorName}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <Link href={`/admin/content/pages/${p.slug}`}>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-8 gap-1.5 px-3 text-xs font-semibold text-ink hover:text-brand"
                        >
                          <Edit className="size-3.5" />
                          Edit Page
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
