import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from '@/constants/images';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createGalleryImage,
  getNextGallerySortOrder,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  InvalidImageError,
  processRoomImage,
  saveProcessedImage,
} from '@/lib/images/processor';
import { logger } from '@/lib/logger';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { publicAssetStorage } from '@/lib/storage/assets';
import { GalleryCategoryEnum } from '@/schemas/content-admin.schema';
import { MAX_GALLERY_BATCH_SIZE } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  try {
    const formData = await request.formData().catch(() => null);
    if (!formData) return apiFail(400, ERROR_MESSAGES.INVALID_MULTIPART_UPLOAD);
    const entries = formData.getAll('files');
    if (entries.some((entry) => !(entry instanceof File)))
      return apiFail(400, ERROR_MESSAGES.EVERY_UPLOAD_MUST_BE_A_FILE);
    const files = entries.filter(
      (entry): entry is File => entry instanceof File,
    );
    const metadata = z
      .object({
        category: GalleryCategoryEnum,
        roomTypeId: z.uuid().nullable(),
        facilityId: z.uuid().nullable(),
      })
      .safeParse({
        category: formData.get('category') || 'other',
        roomTypeId: formData.get('roomTypeId') || null,
        facilityId: formData.get('facilityId') || null,
      });
    if (!metadata.success)
      return apiFail(
        422,
        ERROR_MESSAGES.INVALID_GALLERY_METADATA,
        metadata.error.flatten(),
      );
    const { category, roomTypeId, facilityId } = metadata.data;

    if (files.length === 0) {
      return apiFail(400, ERROR_MESSAGES.NO_FILES_WERE_UPLOADED);
    }

    if (files.length > MAX_GALLERY_BATCH_SIZE) {
      return apiFail(
        400,
        ERROR_MESSAGES.GALLERY_UPLOAD_FILE_LIMIT(MAX_GALLERY_BATCH_SIZE),
      );
    }

    let nextOrder = await getNextGallerySortOrder();

    const results = [];
    const errors = [];

    for (const [fileIndex, file] of files.entries()) {
      const writtenPaths: string[] = [];
      try {
        if (!file.size) throw new InvalidImageError(ERROR_MESSAGES.IMAGE_EMPTY);
        if (file.size > MAX_PHOTO_BYTES)
          throw new InvalidImageError(
            ERROR_MESSAGES.IMAGE_TOO_LARGE(MAX_PHOTO_MB),
          );
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const processed = await processRoomImage(buffer);
        const randomId = crypto.randomUUID();
        const fullFilename = `gallery-${randomId}.webp`;
        const thumbFilename = `gallery-${randomId}-thumb.webp`;

        writtenPaths.push(
          `gallery/${fullFilename}`,
          `gallery/${thumbFilename}`,
        );
        const { imageUrl, thumbnailUrl } = await saveProcessedImage({
          directory: 'gallery',
          filenameBase: `gallery-${randomId}`,
          processed,
        });

        const created = await createGalleryImage({
          category,
          title: file.name.replace(/\.[^/.]+$/, '').slice(0, 150),
          altText: '', // starts empty, marked "Needs alt text"
          imageUrl,
          thumbnailUrl,
          roomTypeId: roomTypeId || null,
          facilityId: facilityId || null,
          width: processed.width,
          height: processed.height,
          blurDataUrl: processed.blurDataUrl,
          isActive: false, // starts as draft
          sortOrder: nextOrder++,
        });

        results.push(created);
      } catch (fileErr) {
        await Promise.allSettled(
          writtenPaths.map((key) =>
            publicAssetStorage('gallery').deleteObject(key),
          ),
        );
        if (!(fileErr instanceof InvalidImageError)) {
          logger.error('api.request_failed', {
            error: fileErr,
            route: '/api/admin/content/gallery/upload',
            operation: 'upload_photo',
          });
        }
        errors.push({
          filename: file.name,
          fileIndex,
          error:
            fileErr instanceof InvalidImageError
              ? fileErr.message
              : ERROR_MESSAGES.FAILED_TO_UPLOAD_PHOTO,
        });
      }
    }

    if (results.length > 0) {
      const clientIp =
        request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
        '127.0.0.1';
      await createAuditLog({
        actorId: guard.context.user.id,
        actorRole: guard.context.role,
        action: 'content.gallery.upload',
        entity: 'gallery_image',
        entityId: results[0].id,
        changes: { count: results.length, errorCount: errors.length },
        ipAddress: clientIp,
      });

      await revalidatePublicSettings();
    }

    return apiOk({
      uploaded: results,
      errors,
      totalUploaded: results.length,
      totalFailed: errors.length,
    });
  } catch (err) {
    logger.error('api.request_failed', {
      error: err,
      route: '/api/admin/content/gallery/upload',
      operation: 'POST',
    });

    return apiFail(500, ERROR_MESSAGES.FAILED_TO_PROCESS_GALLERY_UPLOAD);
  }
}
