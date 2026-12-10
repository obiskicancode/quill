import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import { anonymiseEnquiryRepo } from '@/lib/enquiries/enquiries-admin.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { EnquiryAnonymiseSchema } from '@/schemas/enquiries-admin.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'enquiries.anonymise',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const json = await request.json().catch(() => null);

  const parsed = EnquiryAnonymiseSchema.safeParse(json);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_ANONYMISATION_REQUEST,
      parsed.error.flatten(),
      { noCache: true },
    );
  }

  try {
    const result = await anonymiseEnquiryRepo(id, parsed.data);

    if (!result.success) {
      return apiFail(
        409,
        ERROR_MESSAGES.THIS_ENQUIRY_WAS_UPDATED_BY_SOMEONE_ELSE_REVIEW_THEIR_CHANGES_AND_TRY_AGAIN,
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
      action: 'enquiries.anonymise',
      entity: 'enquiry',
      entityId: id,
      reason: parsed.data.reason,
      changes: {
        anonymised: true,
        reason: parsed.data.reason,
      },
      ipAddress: clientIp,
    });

    return apiOk(result.enquiry, { noCache: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : ERROR_MESSAGES.FAILED_TO_ANONYMISE_ENQUIRY;
    return apiFail(400, message, undefined, { noCache: true });
  }
}
