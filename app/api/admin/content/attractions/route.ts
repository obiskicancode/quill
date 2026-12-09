import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createAdminNearbyAttraction,
  listAdminNearbyAttractions,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { NearbyAttractionSchema } from '@/schemas/content-admin.schema';
import type { NearbyAttractionAdminItem } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const rows = await listAdminNearbyAttractions();

  const items: NearbyAttractionAdminItem[] = rows.map((a) => ({
    id: a.id,
    name: a.name,
    distance: a.distance,
    description: a.description,
    imageUrl: a.imageUrl,
    imageAlt: a.imageAlt,
    sortOrder: a.sortOrder,
    isActive: a.isActive,
    updatedAt: new Date(a.updatedAt).toISOString(),
  }));

  return apiOk(items, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = NearbyAttractionSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;

  const created = await createAdminNearbyAttraction({
    name: data.name,
    distance: data.distance ?? null,
    description: data.description ?? null,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
    isActive: data.isActive ?? true,
  });

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.attraction.create',
    entity: 'nearby_attraction',
    entityId: created.id,
    changes: { name: created.name, distance: created.distance },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk(created, { status: 201 });
}
