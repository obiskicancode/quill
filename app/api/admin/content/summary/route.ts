import { NextRequest } from 'next/server';

import { guardAdminApi } from '@/lib/auth/guards';
import { getAdminContentHubSummary } from '@/lib/db/repositories/content.repo';
import { apiOk } from '@/lib/http/envelope';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const responseData = await getAdminContentHubSummary();

  return apiOk(responseData, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
