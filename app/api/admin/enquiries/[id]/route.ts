import { NextRequest } from 'next/server';

import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  getAdminEnquiryDetail,
  updateEnquiryStatusAndAssignee,
} from '@/lib/enquiries/enquiries-admin.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { EnquiryUpdateSchema } from '@/schemas/enquiries-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'enquiries.view' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const enquiry = await getAdminEnquiryDetail(id);

  if (!enquiry) {
    return apiFail(404, 'Enquiry not found', undefined, { noCache: true });
  }

  return apiOk(enquiry, { noCache: true });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'enquiries.manage',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const json = await request.json().catch(() => null);

  const parsed = EnquiryUpdateSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(422, 'Invalid update data', parsed.error.flatten(), {
      noCache: true,
    });
  }

  try {
    const result = await updateEnquiryStatusAndAssignee(id, parsed.data);

    if (!result.success) {
      return apiFail(
        409,
        'This enquiry was updated by someone else. Review their changes and try again.',
        { stale: true },
        { noCache: true },
      );
    }

    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      '127.0.0.1';
    await createAuditLog({
      actorId: guard.context.user.id,
      actorRole: guard.context.role,
      action: 'enquiries.update',
      entity: 'enquiry',
      entityId: id,
      changes: {
        status: parsed.data.status,
        assignedTo: parsed.data.assignedTo,
        isSpam: parsed.data.isSpam,
      },
      ipAddress: clientIp,
    });

    return apiOk(result.enquiry, { noCache: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to update enquiry';
    return apiFail(400, message, undefined, { noCache: true });
  }
}
