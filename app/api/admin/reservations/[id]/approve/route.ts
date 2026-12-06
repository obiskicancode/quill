import { NextRequest } from 'next/server';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { approveOrDeclineBooking } from '@/lib/db/repositories/reservations.repo';
import { reservationCommand } from '@/lib/db/transaction';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { approveDeclineSchema } from '@/schemas/reservation.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.approve',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);

  const body = await request.json().catch(() => null);
  const parsed = approveDeclineSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_APPROVAL_DATA,
      parsed.error.flatten(),
    );
  }

  const idKey = `admin:approve:${parsed.data.idempotencyKey}`;

  try {
    const updated = await reservationCommand(idKey, parsed.data, id, (tx) =>
      approveOrDeclineBooking(
        id,
        parsed.data.version,
        'approve',
        parsed.data.reason,
        guard.context.user.id,
        guard.context.role,
        tx,
      ),
    );

    return apiOk(updated, { noCache: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_APPROVE_BOOKING;
    const status = message.includes(ERROR_CODES.VERSION_CONFLICT) ? 409 : 400;
    return apiFail(status, message);
  }
}
