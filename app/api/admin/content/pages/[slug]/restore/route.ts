import { NextRequest } from 'next/server';
import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { restorePageRevision } from '@/lib/content/revisions';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import { getSitePageBySlug } from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';

export const dynamic = 'force-dynamic';

const RestoreSchema = z.object({
  revisionId: z.string().uuid(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { slug } = await params;
  const json = await request.json().catch(() => null);

  const parsed = RestoreSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_REVISION_ID,
      parsed.error.flatten(),
    );
  }

  const page = await getSitePageBySlug(slug);

  if (!page) {
    return apiFail(404, ERROR_MESSAGES.SITE_PAGE_NOT_FOUND(slug));
  }

  try {
    const result = await restorePageRevision({
      pageId: page.id,
      revisionId: parsed.data.revisionId,
      staffUserId: guard.context.user.id,
    });

    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      '127.0.0.1';
    await createAuditLog({
      actorId: guard.context.user.id,
      actorRole: guard.context.role,
      action: 'content.page.restore_revision',
      entity: 'site_page',
      entityId: page.id,
      changes: {
        slug,
        restoredFromRevisionId: parsed.data.revisionId,
        newRevisionId: result.newRevisionId,
      },
      ipAddress: clientIp,
    });

    await revalidatePublicSettings();

    return apiOk({
      success: true,
      message: 'Revision successfully restored.',
      newRevisionId: result.newRevisionId,
    });
  } catch (err) {
    return apiFail(
      400,
      err instanceof Error
        ? err.message
        : ERROR_MESSAGES.FAILED_TO_RESTORE_REVISION,
    );
  }
}
