import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { SUCCESS_MESSAGES } from '@/constants/success-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { reorderRoomTypeImages } from '@/lib/db/repositories/inventory.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { ReorderItemsInputSchema } from '@/schemas/inventory.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'rooms.manage' });
  if (!guard.ok) return guard.response;

  const { id: roomTypeId } = await params;
  const body = await request.json().catch(() => null);
  const parsed = ReorderItemsInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.FAILED_TO_UPDATE_SORT_ORDER,
      parsed.error.flatten(),
    );
  }

  try {
    await reorderRoomTypeImages(roomTypeId, parsed.data.items);
    return apiOk({ success: true, message: SUCCESS_MESSAGES.PHOTOS_REORDERED });
  } catch (error) {
    logger.error('api.request_failed', {
      error: error,
      route: '/api/admin/room-types/[id]/images/reorder',
      operation: 'POST',
    });

    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_REORDER_PHOTOS;
    return apiFail(500, message);
  }
}
