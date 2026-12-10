import { NextRequest } from 'next/server';

import { guardAdminApi } from '@/lib/auth/guards';
import { getNewEnquiriesBadgeCount } from '@/lib/enquiries/enquiries-admin.repo';
import { apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'enquiries.view' });
  if (!guard.ok) return guard.response;

  const count = await getNewEnquiriesBadgeCount();

  return apiOk({ count }, { noCache: true });
}
