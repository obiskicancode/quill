import { NextRequest } from 'next/server';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { isExclusionViolation } from '@/lib/db/errors';
import { changeReservationDates } from '@/lib/db/repositories/reservations.repo';
import { reservationCommand } from '@/lib/db/transaction';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { changeDatesSchema } from '@/schemas/reservation.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.change_dates',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);

  const body = await request.json().catch(() => null);
  const parsed = changeDatesSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_DATE_CHANGE_PARAMETERS,
      parsed.error.flatten(),
    );
  }

  const idKey = `admin:change-dates:${parsed.data.idempotencyKey}`;

  try {
    const updated = await reservationCommand(idKey, parsed.data, id, (tx) =>
      changeReservationDates(
        id,
        parsed.data.version,
        parsed.data,
        guard.context.user.id,
        guard.context.role,
        tx,
      ),
    );

    return apiOk(updated, { noCache: true });
  } catch (error) {
    if (isExclusionViolation(error)) {
      return apiFail(409, ERROR_MESSAGES.ROOM_NOT_AVAILABLE_NEW_DATES);
    }
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_CHANGE_DATES;
    const status = message.includes(ERROR_CODES.VERSION_CONFLICT) ? 409 : 400;
    return apiFail(status, message);
  }
}
