import { NextRequest } from 'next/server';

import { guardAdminApi } from '@/lib/auth/guards';
import { listAdminSitePages } from '@/lib/db/repositories/content.repo';
import { apiOk } from '@/lib/http/envelope';
import type { SitePageListItem } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const pages = await listAdminSitePages();
  const items: SitePageListItem[] = pages.map((page) => ({
    id: page.id,
    slug: page.slug,
    title: page.title,
    status: page.status as 'draft' | 'published',
    updatedAt: new Date(page.updatedAt).toISOString(),
    editorName: page.editorFirstName
      ? `${page.editorFirstName} ${page.editorLastName ?? ''}`.trim()
      : null,
  }));

  return apiOk(items, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
