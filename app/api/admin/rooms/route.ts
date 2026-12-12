import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { createAdminRoom } from '@/lib/db/repositories/inventory.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp } from '@/lib/http/request';
import { createRoomPayloadSchema } from '@/schemas/inventory.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'rooms.manage' });
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createRoomPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_ROOM_DATA,
      parsed.error.flatten(),
    );
  }

  const { roomTypeId, ...unitInput } = parsed.data;

  try {
    const created = await createAdminRoom({
      roomTypeId,
      input: unitInput,
      actorId: guard.context.user.id,
      actorRole: guard.context.role,
      ipAddress: clientIp(request) ?? undefined,
    });
    return apiOk(created);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_CREATE_ROOM_UNIT;
    return apiFail(400, message);
  }
}
