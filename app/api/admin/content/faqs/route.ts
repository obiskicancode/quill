import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { validateMarkdownSecurity } from '@/lib/content/markdown-sanitizer';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createAdminFaq,
  listAdminFaqs,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { FaqSchema } from '@/schemas/content-admin.schema';
import type { FaqAdminItem } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const rows = await listAdminFaqs();

  const items: FaqAdminItem[] = rows.map((f) => ({
    id: f.id,
    question: f.question,
    answer: f.answer,
    category: f.category,
    isActive: f.isActive,
    sortOrder: f.sortOrder,
    updatedAt: new Date(f.updatedAt).toISOString(),
  }));

  // Unique category list for datalist suggestions
  const categories = Array.from(
    new Set(rows.map((r) => r.category).filter(Boolean)),
  );

  return apiOk(
    { items, categories },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = FaqSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;

  const sec = validateMarkdownSecurity(data.answer);
  if (!sec.valid) {
    return apiFail(422, sec.errors.join(' '));
  }

  const created = await createAdminFaq({
    question: data.question,
    answer: data.answer,
    category: data.category ?? null,
    isActive: data.isActive,
  });

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.faq.create',
    entity: 'faq',
    entityId: created.id,
    changes: { question: created.question, category: created.category },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk(created, { status: 201 });
}
