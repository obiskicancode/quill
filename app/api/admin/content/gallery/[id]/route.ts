import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkGalleryImageDeleteDependencies } from '@/lib/content/delete-dependencies';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  deleteGalleryImage,
  getGalleryImageById,
  updateGalleryImage,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { readPhotoEdit, storeReplacementPhoto } from '@/lib/images/admin-edit';
import { InvalidImageError } from '@/lib/images/processor';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { publicAssetLocation } from '@/lib/storage/assets';
import { GalleryUpdateSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const { payload, file } = await readPhotoEdit(request);

  const parsed = GalleryUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const existing = await getGalleryImageById(id);

  if (!existing) {
    return apiFail(404, ERROR_MESSAGES.GALLERY_PHOTO_NOT_FOUND);
  }

  const data = parsed.data;

  let replacement;
  try {
    if (file) {
      const roomTypeId =
        publicAssetLocation(existing.imageUrl)?.purpose === 'rooms'
          ? (existing.roomTypeId ?? undefined)
          : undefined;
      replacement = await storeReplacementPhoto(file, roomTypeId);
    }
  } catch (error) {
    if (error instanceof InvalidImageError) return apiFail(422, error.message);
    throw error;
  }

  const updated = await updateGalleryImage(id, {
    ...replacement,
    category: data.category,
    title: data.title ?? null,
    altText: data.altText,
    caption: data.caption ?? null,
    roomTypeId: data.roomTypeId ?? null,
    facilityId: data.facilityId ?? null,
    isActive: data.isActive,
    sortOrder: data.sortOrder ?? existing.sortOrder,
  });
  if (!updated) return apiFail(404, ERROR_MESSAGES.GALLERY_PHOTO_NOT_FOUND);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.gallery.update',
    entity: 'gallery_image',
    entityId: id,
    changes: {
      category: updated.category,
      altText: updated.altText,
      isActive: updated.isActive,
    },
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

  const image = await getGalleryImageById(id);

  if (!image) {
    return apiFail(404, ERROR_MESSAGES.GALLERY_PHOTO_NOT_FOUND);
  }

  // Check delete dependency guards (OG image or room cover)
  const depCheck = await checkGalleryImageDeleteDependencies(id);
  if (!depCheck.canDelete) {
    return apiFail(400, depCheck.blockingReasons.join(' '));
  }

  await deleteGalleryImage(id);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.gallery.delete',
    entity: 'gallery_image',
    entityId: id,
    changes: { imageUrl: image.imageUrl, altText: image.altText },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({
    success: true,
    message: 'Gallery photo deleted successfully.',
  });
}
