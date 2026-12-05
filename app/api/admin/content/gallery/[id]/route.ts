import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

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
import { revalidatePublicSettings } from '@/lib/revalidation';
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
  const json = await request.json().catch(() => null);

  const parsed = GalleryUpdateSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(422, 'Validation failed', parsed.error.flatten());
  }

  const existing = await getGalleryImageById(id);

  if (!existing) {
    return apiFail(404, 'Gallery photo not found.');
  }

  const data = parsed.data;

  const updated = await updateGalleryImage(id, {
    category: data.category,
    title: data.title ?? null,
    altText: data.altText,
    caption: data.caption ?? null,
    roomTypeId: data.roomTypeId ?? null,
    facilityId: data.facilityId ?? null,
    isActive: data.isActive,
    sortOrder: data.sortOrder ?? existing.sortOrder,
  });
  if (!updated) return apiFail(404, 'Gallery photo not found.');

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
    return apiFail(404, 'Gallery photo not found.');
  }

  // Check delete dependency guards (OG image or room cover)
  const depCheck = await checkGalleryImageDeleteDependencies(id);
  if (!depCheck.canDelete) {
    return apiFail(400, depCheck.blockingReasons.join(' '));
  }

  // Delete database record first
  await deleteGalleryImage(id);

  // Clean up files on disk if local
  try {
    if (image.imageUrl && image.imageUrl.startsWith('/uploads/gallery/')) {
      const fullPath = path.join(process.cwd(), 'public', image.imageUrl);
      if (fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath);
      }
    }
    if (
      image.thumbnailUrl &&
      image.thumbnailUrl.startsWith('/uploads/gallery/')
    ) {
      const thumbPath = path.join(process.cwd(), 'public', image.thumbnailUrl);
      if (fs.existsSync(thumbPath)) {
        await fs.promises.unlink(thumbPath);
      }
    }
  } catch {
    // Non-fatal if file was already removed
  }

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
