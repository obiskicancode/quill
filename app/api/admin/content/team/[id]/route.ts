import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  deleteTeamMember,
  getTeamMemberById,
  updateTeamMember,
} from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { TeamMemberSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const m = await getTeamMemberById(id);

  if (!m) return apiFail(404, ERROR_MESSAGES.TEAM_MEMBER_NOT_FOUND);

  return apiOk(m, { headers: { 'Cache-Control': 'no-store' } });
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

  const parsed = TeamMemberSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.VALIDATION_FAILED,
      parsed.error.flatten(),
    );
  }

  const existing = await getTeamMemberById(id);
  if (!existing) return apiFail(404, ERROR_MESSAGES.TEAM_MEMBER_NOT_FOUND);

  const data = parsed.data;

  const updated = await updateTeamMember(id, {
    name: data.name,
    role: data.role ?? null,
    bio: data.bio ?? null,
    imageUrl: data.imageUrl ?? null,
    imageAlt: data.imageAlt ?? null,
    email: data.email || null,
    phone: data.phone ?? null,
    isActive: data.isActive,
    sortOrder: data.sortOrder ?? existing.sortOrder,
  });
  if (!updated) return apiFail(404, ERROR_MESSAGES.TEAM_MEMBER_NOT_FOUND);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.team.update',
    entity: 'team_member',
    entityId: id,
    changes: { name: updated.name, role: updated.role },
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
  const existing = await getTeamMemberById(id);
  if (!existing) return apiFail(404, ERROR_MESSAGES.TEAM_MEMBER_NOT_FOUND);

  await deleteTeamMember(id);

  try {
    if (existing.imageUrl && existing.imageUrl.startsWith('/uploads/team/')) {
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
    action: 'content.team.delete',
    entity: 'team_member',
    entityId: id,
    changes: { name: existing.name },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({ success: true, message: 'Team member deleted successfully.' });
}
