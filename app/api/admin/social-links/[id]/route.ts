import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  deleteSocialLink,
  getSocialLinkById,
  updateSocialLink,
} from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { SocialLinkUpdateSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const existing = await getSocialLinkById(id);
  if (!existing) {
    return apiFail(404, ERROR_MESSAGES.SOCIAL_LINK_NOT_FOUND, undefined, {
      noCache: true,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_PAYLOAD, undefined, {
      noCache: true,
    });
  }

  const parsed = SocialLinkUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
      {
        errors: parsed.error.format(),
      },
      { noCache: true },
    );
  }

  const updated = await updateSocialLink(id, parsed.data);
  await revalidatePublicSettings().catch((error: unknown) => {
    logger.warn('cache.revalidation_failed', {
      error,
      source: 'app/api/admin/social-links/[id]/route.ts',
    });
  });

  return apiOk(updated, { noCache: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const existing = await getSocialLinkById(id);
  if (!existing) {
    return apiFail(404, ERROR_MESSAGES.SOCIAL_LINK_NOT_FOUND, undefined, {
      noCache: true,
    });
  }

  const deleted = await deleteSocialLink(id);
  await revalidatePublicSettings().catch((error: unknown) => {
    logger.warn('cache.revalidation_failed', {
      error,
      source: 'app/api/admin/social-links/[id]/route.ts',
    });
  });

  return apiOk(deleted, { noCache: true });
}
