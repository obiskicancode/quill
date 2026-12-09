import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  countActiveFeaturedTestimonials,
  createTestimonial,
  getNextAdminContentSortOrder,
  listAdminTestimonialsWithRoomType,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { TestimonialSchema } from '@/schemas/content-admin.schema';
import {
  MAX_FEATURED_TESTIMONIALS,
  type TestimonialAdminItem,
} from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const rows = await listAdminTestimonialsWithRoomType();

  const items: TestimonialAdminItem[] = rows.map(({ t, roomName }) => ({
    id: t.id,
    guestName: t.guestName,
    roomTypeId: t.roomTypeId,
    roomTypeName: roomName,
    location: t.location,
    quote: t.quote,
    rating: t.rating,
    stayType: t.stayType,
    isFeatured: t.isFeatured,
    isActive: t.isActive,
    sortOrder: t.sortOrder,
    imageUrl: t.imageUrl,
    imageAlt: t.imageAlt,
    updatedAt: new Date(t.updatedAt).toISOString(),
  }));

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
  const parsed = TestimonialSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;

  // Max 6 featured on home check
  if (data.isFeatured) {
    const featuredCount = await countActiveFeaturedTestimonials();
    if (featuredCount >= MAX_FEATURED_TESTIMONIALS) {
      return apiFail(
        400,
        ERROR_MESSAGES.FEATURED_TESTIMONIAL_LIMIT(MAX_FEATURED_TESTIMONIALS),
      );
    }
  }

  const created = await createTestimonial({
    guestName: data.guestName,
    roomTypeId: data.roomTypeId ?? null,
    location: data.location ?? null,
    quote: data.quote,
    rating: data.rating ?? null,
    stayType: data.stayType ?? null,
    isFeatured: data.isFeatured,
    isActive: data.isActive,
    sortOrder: await getNextAdminContentSortOrder('testimonial'),
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
  });

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.testimonial.create',
    entity: 'testimonial',
    entityId: created.id,
    changes: {
      rating: created.rating,
      isFeatured: created.isFeatured,
    },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk(created, { status: 201 });
}
