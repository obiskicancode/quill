import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import { bulkUpdateEnquiriesRepo } from '@/lib/enquiries/enquiries-admin.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { EnquiryBulkActionSchema } from '@/schemas/enquiries-admin.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'enquiries.manage',
  });
  if (!guard.ok) return guard.response;

  const json = await request.json().catch(() => null);
  const parsed = EnquiryBulkActionSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_BULK_ACTION_PAYLOAD,
      parsed.error.flatten(),
      {
        noCache: true,
      },
    );
  }

  const { action, ids, assignedTo } = parsed.data;
  const result = await bulkUpdateEnquiriesRepo(parsed.data);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  await createAuditLog({
    actorId: guard.context.user.id,
    actorRole: guard.context.role,
    action: `enquiries.bulk_${action}`,
    entity: 'enquiry',
    entityId: ids[0],
    changes: { action, count: result.modifiedCount, ids, assignedTo },
    ipAddress: clientIp,
  });

  return apiOk(
    {
      success: true,
      action,
      modifiedCount: result.modifiedCount,
      message: `Successfully performed ${action} on ${result.modifiedCount} enquiries.`,
    },
    { noCache: true },
  );
}
