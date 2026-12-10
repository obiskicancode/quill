import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { getEnquiryNeighbors } from '@/lib/enquiries/enquiries-admin.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { EnquiryListQuerySchema } from '@/schemas/enquiries-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'enquiries.view' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const url = request.nextUrl;
  const rawParams = {
    tab: url.searchParams.get('tab') || 'new',
    q: url.searchParams.get('q') || undefined,
    type:
      url.searchParams.getAll('type').length > 0
        ? url.searchParams.getAll('type')
        : undefined,
    assignedTo: url.searchParams.get('assignedTo') || undefined,
    from: url.searchParams.get('from') || undefined,
    to: url.searchParams.get('to') || undefined,
    checkInFrom: url.searchParams.get('checkInFrom') || undefined,
    checkInTo: url.searchParams.get('checkInTo') || undefined,
    overdue: url.searchParams.get('overdue') || undefined,
    sort: url.searchParams.get('sort') || 'createdAt',
    order: url.searchParams.get('order') || 'desc',
    page: 1,
    pageSize: 100,
  };

  const parsed = EnquiryListQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_FILTER_QUERY,
      parsed.error.flatten(),
      {
        noCache: true,
      },
    );
  }

  const result = await getEnquiryNeighbors(
    id,
    parsed.data,
    guard.context.user.id,
  );

  return apiOk(result, { noCache: true });
}
