import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import { applyAdminGalleryBulkAction } from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { deletePublicAsset } from '@/lib/storage/assets';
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
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_BULK_ACTION_PAYLOAD,
      parsed.error.flatten(),
    );
  }

  const { ids, action, category, roomTypeId, facilityId } = parsed.data;

  if (action === 'categorize' && !category) {
    return apiFail(
      400,
      ERROR_MESSAGES.CATEGORY_IS_REQUIRED_FOR_CATEGORIZE_ACTION,
    );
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
    return apiFail(
      404,
      ERROR_MESSAGES.NO_MATCHING_IMAGES_FOUND_FOR_BULK_ACTION,
    );
  }
  const { modifiedCount, blocked } = result;
  const imagesToDelete = action === 'delete' ? result.targetImages : [];

  if (action === 'delete') {
    for (const img of imagesToDelete) {
      try {
        if (img.imageUrl) await deletePublicAsset(img.imageUrl);
        if (img.thumbnailUrl) await deletePublicAsset(img.thumbnailUrl);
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
