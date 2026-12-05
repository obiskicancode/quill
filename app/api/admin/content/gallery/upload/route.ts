import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { z } from 'zod';

import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createGalleryImage,
  getNextGallerySortOrder,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  processRoomImage,
  validateImageMagicBytes,
} from '@/lib/images/processor';
import { logger } from '@/lib/logger';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { GalleryCategoryEnum } from '@/schemas/content-admin.schema';
import { MAX_GALLERY_BATCH_SIZE } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  try {
    const formData = await request.formData();
    const entries = formData.getAll('files');
    if (entries.some((entry) => !(entry instanceof File)))
      return apiFail(400, 'Every upload must be a file.');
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
      return apiFail(422, 'Invalid gallery metadata', metadata.error.flatten());
    const { category, roomTypeId, facilityId } = metadata.data;

    if (!files || files.length === 0) {
      return apiFail(400, 'No files were uploaded.');
    }

    if (files.length > MAX_GALLERY_BATCH_SIZE) {
      return apiFail(
        400,
        `You can upload at most ${MAX_GALLERY_BATCH_SIZE} files at once.`,
      );
    }

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'gallery');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Determine current max sortOrder
    let nextOrder = await getNextGallerySortOrder();

    const results = [];
    const errors = [];

    for (const [fileIndex, file] of files.entries()) {
      const writtenPaths: string[] = [];
      try {
        if (!file.size || file.size > 10 * 1024 * 1024)
          throw new Error('Images must be between 1 byte and 10 MB.');
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const magic = validateImageMagicBytes(buffer);
        if (!magic.valid) {
          errors.push({
            filename: file.name,
            fileIndex,
            error: magic.error || 'Invalid image format.',
          });
          continue;
        }

        const processed = await processRoomImage(buffer);
        const randomId = crypto.randomUUID();
        const fullFilename = `gallery-${randomId}.webp`;
        const thumbFilename = `gallery-${randomId}-thumb.webp`;

        const fullPath = path.join(uploadsDir, fullFilename);
        const thumbPath = path.join(uploadsDir, thumbFilename);

        writtenPaths.push(fullPath, thumbPath);
        await fs.promises.writeFile(fullPath, processed.fullBuffer);
        await fs.promises.writeFile(thumbPath, processed.thumbBuffer);

        const imageUrl = `/uploads/gallery/${fullFilename}`;
        const thumbnailUrl = `/uploads/gallery/${thumbFilename}`;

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
          writtenPaths.map((filename) => fs.promises.unlink(filename)),
        );
        errors.push({
          filename: file.name,
          fileIndex,
          error:
            fileErr instanceof Error ? fileErr.message : 'Processing failed',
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

    return apiFail(
      500,
      err instanceof Error ? err.message : 'Failed to process gallery upload.',
    );
  }
}
