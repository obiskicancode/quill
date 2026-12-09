import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkFacilityDeleteDependencies } from '@/lib/content/delete-dependencies';
import { resolveUniqueFacilitySlug } from '@/lib/content/facility-slug';
import { validateFacilitySlugLock } from '@/lib/content/slug';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  deleteFacility,
  detachGalleryImagesFromFacility,
  getFacilityById,
  updateFacility,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { FacilitySchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const facility = await getFacilityById(id);

  if (!facility) {
    return apiFail(404, ERROR_MESSAGES.FACILITY_NOT_FOUND);
  }

  return apiOk(facility, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const json = await request.json().catch(() => null);

  const parsed = FacilitySchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const existing = await getFacilityById(id);

  if (!existing) {
    return apiFail(404, ERROR_MESSAGES.FACILITY_NOT_FOUND);
  }

  const data = parsed.data;

  const slugLock = validateFacilitySlugLock({
    isPublished: existing.isActive,
    currentSlug: existing.slug,
    newSlug: data.slug,
    confirmSlugChange: data.confirmSlugChange,
  });

  if (!slugLock.allowed) {
    return apiFail(
      400,
      slugLock.reason ||
        ERROR_MESSAGES.SLUG_CANNOT_BE_MODIFIED_WITHOUT_CONFIRMATION,
    );
  }

  let finalSlug = existing.slug;
  if (data.slug && data.slug !== existing.slug) {
    finalSlug = await resolveUniqueFacilitySlug(data.slug, existing.id);
  }

  const updated = await updateFacility(id, {
    name: data.name,
    slug: finalSlug,
    description: data.description ?? null,
    openingHours: data.openingHours ?? null,
    pricing: data.pricing ?? null,
    priceNote: data.priceNote ?? null,
    capacity: data.capacity ?? null,
    ctaLabel: data.ctaLabel ?? null,
    ctaTopic: data.ctaTopic ?? null,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
    isActive: data.isActive,
  });
  if (!updated) return apiFail(404, ERROR_MESSAGES.FACILITY_NOT_FOUND);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.facility.update',
    entity: 'facility',
    entityId: id,
    changes: { name: updated.name, slug: updated.slug },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk(updated);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const detachImages =
    request.nextUrl.searchParams.get('detach_images') === 'true';

  const facility = await getFacilityById(id);

  if (!facility) {
    return apiFail(404, ERROR_MESSAGES.FACILITY_NOT_FOUND);
  }

  const depCheck = await checkFacilityDeleteDependencies(id);
  if (!depCheck.canDelete) {
    if (detachImages) {
      // Detach photos first
      await detachGalleryImagesFromFacility(id);
    } else {
      return apiFail(
        400,
        depCheck.blockingMessage ||
          ERROR_MESSAGES.CANNOT_DELETE_FACILITY_BECAUSE_GALLERY_IMAGES_ARE_LINKED,
        {
          linkedImageCount: depCheck.linkedImageCount,
          linkedImages: depCheck.linkedImages,
        },
      );
    }
  }

  await deleteFacility(id);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.facility.delete',
    entity: 'facility',
    entityId: id,
    changes: { name: facility.name, slug: facility.slug },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({ success: true, message: 'Facility deleted successfully.' });
}
