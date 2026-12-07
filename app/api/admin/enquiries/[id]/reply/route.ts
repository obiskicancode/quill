import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';

import { guardAdminApi } from '@/lib/auth/guards';
import { submitAdminEnquiryReply } from '@/lib/enquiries/enquiries-admin.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp, userAgent } from '@/lib/http/request';
import { EnquiryReplySchema } from '@/schemas/enquiries-admin.schema';

export const dynamic = 'force-dynamic';

export async function POST(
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
  const parsed = EnquiryReplySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return apiFail(422, 'Invalid reply payload', parsed.error.flatten(), {
      noCache: true,
    });

  const {
    channel,
    subject,
    body,
    closeAfterSending,
    idempotencyKey,
    templateKey,
  } = parsed.data;
  const key = `enquiry-reply:${guard.context.user.id}:${id}:${idempotencyKey}`;
  const requestHash = createHash('sha256')
    .update(JSON.stringify(parsed.data))
    .digest('hex');

  const result = await submitAdminEnquiryReply({
    key,
    requestHash,
    enquiryId: id,
    staffUserId: guard.context.user.id,
    actorRole: guard.context.role,
    channel,
    subject,
    body,
    closeAfterSending,
    templateKey,
    ipAddress: clientIp(request),
    userAgent: userAgent(request),
  });
  if (result.kind === 'conflict')
    return apiFail(
      409,
      'This retry key belongs to a different reply.',
      undefined,
      {
        noCache: true,
      },
    );
  if (result.kind === 'replay')
    return apiOk(result.response, { noCache: true });
  if (result.kind === 'processing')
    return apiFail(409, 'This reply is already being processed.', undefined, {
      noCache: true,
    });
  if (result.kind === 'missing' || result.kind === 'invalid')
    return apiFail(
      result.kind === 'missing' ? 404 : 400,
      'Enquiry is missing or has no usable contact details.',
      undefined,
      { noCache: true },
    );
  return apiOk(result.response, { noCache: true });
}
