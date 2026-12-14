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
import { requireAdminPage } from '@/lib/auth/guards';
import { listAdminSitePages } from '@/lib/db/repositories/content.repo';

export const metadata = {
  title: 'Site Pages | Admin',
};

export default async function SitePagesListPage() {
  await requireAdminPage('content.manage');

  const pages = (await listAdminSitePages()).map((page) => ({
    ...page,
    editorName: [page.editorFirstName, page.editorLastName]
      .filter(Boolean)
      .join(' '),
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Site Pages" />

      <ContentNav />

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="flex items-center justify-between border-b border-line bg-muted/40 px-5 py-3.5">
          <div>
            <h2 className="text-small font-semibold text-ink">
              {pages.length} pages
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-5 py-3">Page Title & Slug</TableHead>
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

                    <TableCell className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${
                          isPublished
                            ? 'bg-success/10 text-success'
                            : 'bg-muted/10 text-muted-foreground'
                        }`}
                      >
                        {isPublished ? 'Published' : 'Draft'}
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
