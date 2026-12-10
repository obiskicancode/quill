import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { resolveUniqueFacilitySlug } from '@/lib/content/facility-slug';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createFacility,
  getNextAdminContentSortOrder,
  listAdminFacilities,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { FacilitySchema } from '@/schemas/content-admin.schema';
import type { FacilityAdminItem } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const rows = await listAdminFacilities();

  const items: FacilityAdminItem[] = rows.map(
    ({ facility, linkedGalleryCount }) => ({
      id: facility.id,
      name: facility.name,
      slug: facility.slug,
      description: facility.description,
      icon: facility.icon,
      kind: facility.kind,
      openingHours: facility.openingHours,
      pricing: (facility.pricing as 'free' | 'paid' | 'custom') ?? null,
      priceNote: facility.priceNote,
      capacity: facility.capacity,
      ctaLabel: facility.ctaLabel,
      ctaTopic: facility.ctaTopic,
      imageUrl: facility.imageUrl,
      imageAlt: facility.imageAlt,
      isActive: facility.isActive,
      sortOrder: facility.sortOrder,
      linkedGalleryCount: Number(linkedGalleryCount || 0),
      updatedAt: new Date(facility.updatedAt).toISOString(),
    }),
  );

  return apiOk(items, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = FacilitySchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;
  const slug = await resolveUniqueFacilitySlug(data.slug || data.name);

  const created = await createFacility({
    name: data.name,
    slug,
    description: data.description ?? null,
    openingHours: data.openingHours ?? null,
    pricing: data.pricing ?? null,
    priceNote: data.priceNote ?? null,
    capacity: data.capacity ?? null,
    ctaLabel: data.ctaLabel ?? null,
    ctaTopic: data.ctaTopic ?? null,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
    isActive: data.isActive,
    sortOrder: await getNextAdminContentSortOrder('facility'),
  });

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.facility.create',
    entity: 'facility',
    entityId: created.id,
    changes: { name: created.name, slug: created.slug },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk(created, { status: 201 });
}
