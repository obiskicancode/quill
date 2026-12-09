import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  deleteNearbyAttraction,
  getNearbyAttractionById,
  updateNearbyAttraction,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { NearbyAttractionSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const a = await getNearbyAttractionById(id);

  if (!a) return apiFail(404, ERROR_MESSAGES.NEARBY_ATTRACTION_NOT_FOUND);

  return apiOk(a, { headers: { 'Cache-Control': 'no-store' } });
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

  const parsed = NearbyAttractionSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const existing = await getNearbyAttractionById(id);

  if (!existing)
    return apiFail(404, ERROR_MESSAGES.NEARBY_ATTRACTION_NOT_FOUND);

  const data = parsed.data;

  const updated = await updateNearbyAttraction(id, {
    name: data.name,
    distance: data.distance ?? null,
    description: data.description ?? null,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
    sortOrder: data.sortOrder ?? existing.sortOrder,
    isActive: data.isActive ?? existing.isActive,
  });
  if (!updated) return apiFail(404, ERROR_MESSAGES.NEARBY_ATTRACTION_NOT_FOUND);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.attraction.update',
    entity: 'nearby_attraction',
    entityId: id,
    changes: { name: updated.name, distance: updated.distance },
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
  const existing = await getNearbyAttractionById(id);

  if (!existing)
    return apiFail(404, ERROR_MESSAGES.NEARBY_ATTRACTION_NOT_FOUND);

  await deleteNearbyAttraction(id);

  try {
    if (
      existing.imageUrl &&
      existing.imageUrl.startsWith('/uploads/attractions/')
    ) {
      const fullPath = path.join(process.cwd(), 'public', existing.imageUrl);
      if (fs.existsSync(fullPath)) await fs.promises.unlink(fullPath);
    }
  } catch {
    // Non-fatal
  }

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.attraction.delete',
    entity: 'nearby_attraction',
    entityId: id,
    changes: { name: existing.name },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({ success: true, message: 'Attraction deleted successfully.' });
}
