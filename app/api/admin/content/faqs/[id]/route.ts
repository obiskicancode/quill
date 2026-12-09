import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { validateMarkdownSecurity } from '@/lib/content/markdown-sanitizer';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  deleteFaq,
  getFaqById,
  updateFaq,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { FaqSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const f = await getFaqById(id);

  if (!f) return apiFail(404, ERROR_MESSAGES.FAQ_NOT_FOUND);

  return apiOk(f, { headers: { 'Cache-Control': 'no-store' } });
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

  const parsed = FaqSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const existing = await getFaqById(id);
  if (!existing) return apiFail(404, ERROR_MESSAGES.FAQ_NOT_FOUND);

  const data = parsed.data;

  const sec = validateMarkdownSecurity(data.answer);
  if (!sec.valid) {
    return apiFail(422, sec.errors.join(' '));
  }

  const updated = await updateFaq(id, {
    question: data.question,
    answer: data.answer,
    category: data.category ?? null,
    isActive: data.isActive,
    sortOrder: data.sortOrder ?? existing.sortOrder,
  });
  if (!updated) return apiFail(404, ERROR_MESSAGES.FAQ_NOT_FOUND);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.faq.update',
    entity: 'faq',
    entityId: id,
    changes: { question: updated.question, category: updated.category },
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
  const existing = await getFaqById(id);
  if (!existing) return apiFail(404, ERROR_MESSAGES.FAQ_NOT_FOUND);

  await deleteFaq(id);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.faq.delete',
    entity: 'faq',
    entityId: id,
    changes: { question: existing.question },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({ success: true, message: 'FAQ deleted successfully.' });
}
