import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import { reorderAdminContent } from '@/lib/db/repositories/content.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { revalidatePublicSettings } from '@/lib/revalidation';
import { ReorderSchema } from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = ReorderSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_REORDER_PAYLOAD,
      parsed.error.flatten(),
    );
  }

  const { ids } = parsed.data;

  // Update sortOrder sequentially
  await reorderAdminContent('facility', ids);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: 'content.facilities.reorder',
    entity: 'facility',
    entityId: ids[0],
    changes: { count: ids.length, ids },
    ipAddress: clientIp,
  });

  await revalidatePublicSettings();

  return apiOk({
    success: true,
    message: 'Facilities reordered successfully.',
  });
}
