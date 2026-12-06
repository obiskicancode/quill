import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { resendReservationConfirmation } from '@/lib/db/repositories/reservations.repo';
import { reservationCommand } from '@/lib/db/transaction';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { resendConfirmationSchema } from '@/schemas/reservation.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.resend',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);

  const body = await request.json().catch(() => null);
  const parsed = resendConfirmationSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_RESEND_PARAMETERS,
      parsed.error.flatten(),
    );
  }

  const idKey = `admin:resend:${parsed.data.idempotencyKey}`;

  try {
    const result = await reservationCommand(idKey, parsed.data, id, (tx) =>
      resendReservationConfirmation(
        id,
        parsed.data.templateKey,
        parsed.data.recipient,
        guard.context.user.id,
        guard.context.role,
        tx,
      ),
    );

    return apiOk(result, { noCache: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_RESEND_NOTIFICATION;
    return apiFail(400, message);
  }
}
