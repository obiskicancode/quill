import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { SUCCESS_MESSAGES } from '@/constants/success-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { getGalleryImageById } from '@/lib/db/repositories/content.repo';
import {
  deleteRoomTypeImage,
  updateImageDetails,
} from '@/lib/db/repositories/inventory.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { readPhotoEdit, storeReplacementPhoto } from '@/lib/images/admin-edit';
import { ImageUpdateSchema } from '@/schemas/inventory.schema';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ imageId: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'rooms.manage' });
  if (!guard.ok) return guard.response;

  const { imageId } = await params;
  const { payload, file } = await readPhotoEdit(request);
  const parsed = ImageUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_IMAGE_UPDATE_DATA,
      parsed.error.flatten(),
    );
  }

  try {
    const existing = await getGalleryImageById(imageId);
    if (!existing?.roomTypeId)
      return apiFail(404, ERROR_MESSAGES.IMAGE_NOT_FOUND);
    const replacement = file
      ? await storeReplacementPhoto(file, existing.roomTypeId)
      : undefined;
    await updateImageDetails(
      imageId,
      parsed.data,
      replacement,
      existing.roomTypeId,
    );
    return apiOk({ success: true, message: SUCCESS_MESSAGES.IMAGE_UPDATED });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_UPDATE_IMAGE;
    return apiFail(400, message);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ imageId: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'rooms.manage' });
  if (!guard.ok) return guard.response;

  const { imageId } = await params;
  try {
    const existing = await getGalleryImageById(imageId);
    if (!existing?.roomTypeId)
      return apiFail(404, ERROR_MESSAGES.IMAGE_NOT_FOUND);
    await deleteRoomTypeImage(imageId, existing.roomTypeId);
    return apiOk({ success: true, message: SUCCESS_MESSAGES.IMAGE_DELETED });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_DELETE_IMAGE;
    return apiFail(400, message);
  }
}
