import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkPageUnpublishDependencies } from '@/lib/content/delete-dependencies';
import {
  parseMarkdownToRichBlocks,
  richBlocksToMarkdown,
  validateMarkdownSecurity,
} from '@/lib/content/markdown-sanitizer';
import { updateAdminSitePage } from '@/lib/content/revisions';
import { getSitePageBySlug } from '@/lib/db/repositories/content.repo';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import {
  AboutStructuredContentSchema,
  HomeStructuredContentSchema,
  SitePageUpdateSchema,
} from '@/schemas/content-admin.schema';
import type {
  PolicyContextSettings,
  SitePageDetail,
} from '@/types/content-admin.types';
import type { RichBlock } from '@/types/content.types';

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

  const rawContent = (page.content as Record<string, unknown>) ?? {};
  let bodyMarkdown = '';
  let parsedBlocks: RichBlock[] = [];

  if (typeof rawContent.bodyMarkdown === 'string') {
    bodyMarkdown = rawContent.bodyMarkdown;
    parsedBlocks = parseMarkdownToRichBlocks(bodyMarkdown);
  } else if (Array.isArray(rawContent.body)) {
    parsedBlocks = rawContent.body as RichBlock[];
    bodyMarkdown = richBlocksToMarkdown(parsedBlocks);
  }

  // Load hotel settings for policy context if relevant
  let policyContext: PolicyContextSettings | undefined;
  if (
    ['cancellation-policy', 'house-rules', 'terms', 'privacy'].includes(slug)
  ) {
    const settings = await getHotelSettings();
    if (settings) {
      policyContext = {
        cancellationPolicyType: settings.cancellationPolicyType,
        freeCancellationHours: settings.freeCancellationHours,
        refundPercentAfterWindow: (settings.refundBpsAfterWindow ?? 0) / 100,
        noShowPolicy: null,
        checkInTime: settings.checkInTime,
        checkOutTime: settings.checkOutTime,
        smokingPolicy: settings.smokingPolicy,
        petsAllowed: settings.petsAllowed,
        idRequiredAtCheckin: settings.idRequiredAtCheckIn,
      };
    }
  }

  const structuredContent = (rawContent.structured ?? {}) as Record<
    string,
    unknown
  >;

  const detail: SitePageDetail = {
    id: page.id,
    slug: page.slug,
    title: page.title,
    status: page.status as 'draft' | 'published',
    metaTitle: page.metaTitle,
    metaDescription: page.metaDescription,
    ogImageUrl: page.ogImageUrl,
    heroImageUrl: page.heroImageUrl,
    heroImageAlt: page.heroImageAlt,
    bodyMarkdown,
    parsedBlocks,
    structuredContent,
    updatedAt: new Date(page.updatedAt).toISOString(),
    policyContext,
  };

  return apiOk(detail, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { slug } = await params;
  const json = await request.json().catch(() => null);

  const parsed = SitePageUpdateSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const payload = parsed.data;

  const secCheck = validateMarkdownSecurity(payload.bodyMarkdown);
  if (!secCheck.valid) {
    return apiFail(422, secCheck.errors.join(' '));
  }

  if (payload.status === 'draft') {
    const unpublishCheck = checkPageUnpublishDependencies(slug);
    if (!unpublishCheck.canUnpublish) {
      return apiFail(
        400,
        unpublishCheck.reason ||
          ERROR_MESSAGES.UNPUBLISHING_THIS_PAGE_IS_BLOCKED,
      );
    }
  }

  const structuredSchema =
    slug === 'home'
      ? HomeStructuredContentSchema
      : slug === 'about'
        ? AboutStructuredContentSchema
        : null;
  const structured = structuredSchema?.safeParse(payload.structuredContent);
  if (structured && !structured.success)
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_PAGE_SECTIONS,
      structured.error.flatten(),
    );

  const result = await updateAdminSitePage({
    slug,
    expectedVersion: payload.expectedVersion,
    title: payload.title,
    metaTitle: payload.metaTitle,
    metaDescription: payload.metaDescription,
    ogImageUrl: payload.ogImageUrl,
    status: payload.status,
    bodyMarkdown: payload.bodyMarkdown,
    structuredContent: structured?.data ?? payload.structuredContent,
    staffUserId: guard.context.user.id,
    actorRole: guard.context.role,
    ipAddress:
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      '127.0.0.1',
  });
  if (result.kind === 'missing')
    return apiFail(404, ERROR_MESSAGES.SITE_PAGE_NOT_FOUND(slug));
  if (result.kind === 'conflict') {
    return apiFail(
      409,
      ERROR_MESSAGES.THIS_PAGE_WAS_CHANGED_BY_SOMEONE_ELSE_REVIEW_THEIR_CHANGES_BEFORE_SAVING,
    );
  }

  await revalidatePublicSettings();
  return apiOk({
    id: result.page.id,
    slug: result.page.slug,
    title: result.page.title,
    status: result.page.status,
    updatedAt: new Date(result.page.updatedAt).toISOString(),
  });
}
