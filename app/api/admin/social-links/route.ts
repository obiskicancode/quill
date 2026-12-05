import crypto from 'node:crypto';

import { guardAdminApi } from '@/lib/auth/guards';
import {
  createSocialLink,
  listSocialLinks,
} from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { SocialLinkInputSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const links = await listSocialLinks(false);
  links.sort((a, b) => a.sortOrder - b.sortOrder);

  return apiOk(links, { noCache: true });
}

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, 'Invalid JSON payload', undefined, { noCache: true });
  }

  const parsed = SocialLinkInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || 'Validation error',
      {
        errors: parsed.error.format(),
      },
      { noCache: true },
    );
  }

  // Enforce one link per platform
  const existingLinks = await listSocialLinks(false);
  if (
    existingLinks.some(
      (l) => l.platform.toLowerCase() === parsed.data.platform.toLowerCase(),
    )
  ) {
    return apiFail(
      400,
      `A link for ${parsed.data.platform} already exists. Please edit the existing entry.`,
      undefined,
      { noCache: true },
    );
  }

  const id = crypto.randomUUID();
  const created = await createSocialLink({
    id,
    ...parsed.data,
  });

  await revalidatePublicSettings().catch((error: unknown) => {
    logger.warn('cache.revalidation_failed', {
      error,
      source: 'app/api/admin/social-links/route.ts',
    });
  });

  return apiOk(created, { noCache: true });
}
