import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import { applyAdminGalleryBulkAction } from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { GalleryBulkSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = GalleryBulkSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(422, 'Invalid bulk action payload', parsed.error.flatten());
  }

  const { ids, action, category, roomTypeId, facilityId } = parsed.data;

  if (action === 'categorize' && !category) {
    return apiFail(400, 'Category is required for categorize action.');
  }

  const result = await applyAdminGalleryBulkAction({
    ids,
    action,
    category,
    roomTypeId,
    facilityId,
  });
  if (
    result.targetImages.length === 0 &&
    result.modifiedCount === 0 &&
    result.blocked.length === 0
  ) {
    return apiFail(404, 'No matching images found for bulk action.');
  }
  const { modifiedCount, blocked } = result;
  const imagesToDelete = action === 'delete' ? result.targetImages : [];

  if (action === 'delete') {
    for (const img of imagesToDelete) {
      try {
        if (img.imageUrl?.startsWith('/uploads/gallery/')) {
          const fullPath = path.join(process.cwd(), 'public', img.imageUrl);
          if (fs.existsSync(fullPath)) await fs.promises.unlink(fullPath);
        }
        if (img.thumbnailUrl?.startsWith('/uploads/gallery/')) {
          const thumbPath = path.join(
            process.cwd(),
            'public',
            img.thumbnailUrl,
          );
          if (fs.existsSync(thumbPath)) await fs.promises.unlink(thumbPath);
        }
      } catch {
        // Ignore file unlink errors
      }
    }
  }

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: `content.gallery.bulk_${action}`,
    entity: 'gallery_image',
    entityId: ids[0],
    changes: { action, count: modifiedCount, blockedCount: blocked.length },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({
    success: true,
    action,
    processedCount: modifiedCount,
    blockedCount: blocked.length,
    blocked,
  });
}
