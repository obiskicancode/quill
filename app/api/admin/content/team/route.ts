import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  createTeamMember,
  getNextAdminContentSortOrder,
  listAdminTeamMembers,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { TeamMemberSchema } from '@/schemas/content-admin.schema';
import type { TeamMemberAdminItem } from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const rows = await listAdminTeamMembers();

  const items: TeamMemberAdminItem[] = rows.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    bio: m.bio,
    imageUrl: m.imageUrl,
    imageAlt: m.imageAlt,
    email: m.email,
    phone: m.phone,
    isActive: m.isActive,
    sortOrder: m.sortOrder,
    updatedAt: new Date(m.updatedAt).toISOString(),
  }));

  return apiOk(items, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = TeamMemberSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;

  const created = await createTeamMember({
    name: data.name,
    role: data.role ?? null,
    bio: data.bio ?? null,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
    email: data.email || null,
    phone: data.phone ?? null,
    isActive: data.isActive,
    sortOrder: await getNextAdminContentSortOrder('team'),
  });

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.team.create',
    entity: 'team_member',
    entityId: created.id,
    changes: { name: created.name, role: created.role },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk(created, { status: 201 });
}
