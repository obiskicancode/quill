import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  countActiveFeaturedTestimonials,
  deleteTestimonial,
  getTestimonialById,
  updateTestimonial,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { TestimonialSchema } from '@/schemas/content-admin.schema';
import { MAX_FEATURED_TESTIMONIALS } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const t = await getTestimonialById(id);

  if (!t) return apiFail(404, ERROR_MESSAGES.TESTIMONIAL_NOT_FOUND);

  return apiOk(t, { headers: { 'Cache-Control': 'no-store' } });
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

  const parsed = TestimonialSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const existing = await getTestimonialById(id);

  if (!existing) return apiFail(404, ERROR_MESSAGES.TESTIMONIAL_NOT_FOUND);

  const data = parsed.data;

  // Max 6 featured check
  if (data.isFeatured) {
    const featuredCount = await countActiveFeaturedTestimonials(id);

    if (featuredCount >= MAX_FEATURED_TESTIMONIALS) {
      return apiFail(
        400,
        ERROR_MESSAGES.FEATURED_TESTIMONIAL_LIMIT(MAX_FEATURED_TESTIMONIALS),
      );
    }
  }

  const updated = await updateTestimonial(id, {
    guestName: data.guestName,
    roomTypeId: data.roomTypeId ?? null,
    location: data.location ?? null,
    quote: data.quote,
    rating: data.rating ?? null,
    stayType: data.stayType ?? null,
    isFeatured: data.isFeatured,
    isActive: data.isActive,
    sortOrder: data.sortOrder ?? existing.sortOrder,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
  });
  if (!updated) return apiFail(404, ERROR_MESSAGES.TESTIMONIAL_NOT_FOUND);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.testimonial.update',
    entity: 'testimonial',
    entityId: id,
    changes: {
      rating: updated.rating,
      isFeatured: updated.isFeatured,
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
  const existing = await getTestimonialById(id);

  if (!existing) return apiFail(404, ERROR_MESSAGES.TESTIMONIAL_NOT_FOUND);

  await deleteTestimonial(id);

  // Clean up photo on disk if local
  try {
    if (
      existing.imageUrl &&
      existing.imageUrl.startsWith('/uploads/testimonials/')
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
    action: 'content.testimonial.delete',
    entity: 'testimonial',
    entityId: id,
    changes: { id },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({ success: true, message: 'Testimonial deleted successfully.' });
}
