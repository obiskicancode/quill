import { desc, eq } from 'drizzle-orm';
import { Edit } from 'lucide-react';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { PageHeader } from '@/components/admin/PageHeader';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { sitePagePublicPath } from '@/constants/content';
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
            <h2 className="text-small font-semibold text-ink">
              Fixed Site Pages ({pages.length})
            </h2>
            <p className="text-caption text-muted-foreground">
              Page URLs are fixed to ensure routing consistency with public
              guest links.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-5 py-3">Page Title & Slug</TableHead>
                <TableHead className="px-5 py-3">Summary</TableHead>
                <TableHead className="px-5 py-3">Status</TableHead>
                <TableHead className="px-5 py-3">Last Updated</TableHead>
                <TableHead className="px-5 py-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line">
              {pages.map((p) => {
                const isPublished = p.status === 'published';
                return (
                  <TableRow
                    key={p.id}
                    className="transition-colors hover:bg-muted/60"
                  >
                    <TableCell className="px-5 py-3.5">
                      <div className="font-semibold text-ink">{p.title}</div>
                      <div className="mt-0.5 font-mono text-caption text-muted-foreground">
                        {sitePagePublicPath(p.slug)}
                      </div>
                    </TableCell>

                    <TableCell className="line-clamp-2 max-w-xs px-5 py-3.5 text-muted-foreground">
                      {p.description}
                    </TableCell>

                    <TableCell className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${
                          isPublished
                            ? 'bg-success/10 text-success'
                            : 'bg-muted/10 text-muted-foreground'
                        }`}
                      >
                        {isPublished
                          ? 'Published'
                          : p.slug === 'home'
                            ? 'Draft content'
                            : 'Draft'}
                      </span>
                    </TableCell>

                    <TableCell className="px-5 py-3.5 text-muted-foreground">
                      <div>
                        {new Date(p.updatedAt).toLocaleDateString('en-GB')}
                      </div>
                      {p.editorName && (
                        <div className="mt-0.5 text-caption text-muted-foreground/80">
                          by {p.editorName}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="px-5 py-3.5 text-right">
                      <ButtonLink
                        href={`/admin/content/pages/${p.slug}`}
                        variant="secondary"
                        size="sm"
                        className="h-8 gap-1.5 px-3 text-caption font-semibold text-ink hover:text-brand-ink"
                      >
                        <Edit className="size-3.5" />
                        Edit Page
                      </ButtonLink>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
