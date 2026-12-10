import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkRoomStatusImpact } from '@/lib/db/repositories/inventory.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'rooms.view' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  try {
    const impact = await checkRoomStatusImpact(id);
    return apiOk(impact, { noCache: true });
  } catch (error) {
    logger.error('api.request_failed', {
      error: error,
      route: '/api/admin/rooms/[id]/status-impact',
      operation: 'GET',
    });

    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_CHECK_ROOM_IMPACT;
    return apiFail(500, message);
  }
}
