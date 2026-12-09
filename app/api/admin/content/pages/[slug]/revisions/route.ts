import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { listPageRevisions } from '@/lib/content/revisions';
import { getSitePageBySlug } from '@/lib/db/repositories/content.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { slug } = await params;

  const page = await getSitePageBySlug(slug);

  if (!page) {
    return apiFail(404, ERROR_MESSAGES.SITE_PAGE_NOT_FOUND(slug));
  }

  const revisions = await listPageRevisions(page.id);

  return apiOk(revisions, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
