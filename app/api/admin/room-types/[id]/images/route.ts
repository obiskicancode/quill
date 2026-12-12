import crypto from 'crypto';
import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from '@/constants/images';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  addRoomTypeImage,
  RoomPhotoLimitError,
} from '@/lib/db/repositories/inventory.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  InvalidImageError,
  processRoomImage,
  saveProcessedImage,
} from '@/lib/images/processor';
import { logger } from '@/lib/logger';
import { deletePublicAsset } from '@/lib/storage/assets';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;
  const guard = await guardAdminApi(request, { permission: 'rooms.manage' });
  if (!guard.ok) return guard.response;

  const { id: roomTypeId } = await params;

  let uploaded: { imageUrl: string; thumbnailUrl: string } | undefined;
  try {
    const formData = await request.formData().catch(() => null);
    if (!formData) return apiFail(400, ERROR_MESSAGES.INVALID_MULTIPART_UPLOAD);
    const file = formData.get('file');
    const altText = (formData.get('altText') as string) || '';
    const caption = (formData.get('caption') as string) || '';
    const isCover = formData.get('isCover') === 'true';

    if (!file || !(file instanceof Blob)) {
      return apiFail(400, ERROR_MESSAGES.IMAGE_FILE_REQUIRED);
    }

    if (!altText.trim()) {
      return apiFail(422, ERROR_MESSAGES.ALT_TEXT_REQUIRED_FOR_ACCESSIBILITY);
    }

    if (!file.size) return apiFail(400, ERROR_MESSAGES.IMAGE_EMPTY);
    if (file.size > MAX_PHOTO_BYTES)
      return apiFail(400, ERROR_MESSAGES.IMAGE_TOO_LARGE(MAX_PHOTO_MB));
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const processed = await processRoomImage(buffer);

    const filenameBase = `${roomTypeId}-${crypto.randomBytes(6).toString('hex')}`;
    const { imageUrl, thumbnailUrl } = await saveProcessedImage({
      filenameBase,
      processed,
    });

    uploaded = { imageUrl, thumbnailUrl };
    const roomImage = await addRoomTypeImage({
      roomTypeId,
      imageUrl,
      thumbnailUrl,
      blurDataUrl: processed.blurDataUrl,
      width: processed.width,
      height: processed.height,
      altText: altText.trim(),
      caption: caption.trim() || undefined,
      isCover,
    });

    return apiOk(roomImage);
  } catch (error) {
    if (uploaded)
      await Promise.allSettled([
        deletePublicAsset(uploaded.imageUrl),
        deletePublicAsset(uploaded.thumbnailUrl),
      ]);
    if (
      error instanceof InvalidImageError ||
      error instanceof RoomPhotoLimitError
    )
      return apiFail(400, error.message);
    logger.error('api.request_failed', {
      error,
      route: '/api/admin/room-types/[id]/images',
      operation: 'POST',
    });
    return apiFail(500, ERROR_MESSAGES.FAILED_TO_UPLOAD_PHOTO);
  }
}
