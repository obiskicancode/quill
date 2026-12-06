import { NextRequest } from 'next/server';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { requireStepUp } from '@/lib/auth/step-up';
import { issueRefundAdmin } from '@/lib/db/repositories/reservations.repo';
import { reservationCommand } from '@/lib/db/transaction';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { refundSchema } from '@/schemas/reservation.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'payments.refund',
  });
  if (!guard.ok) return guard.response;

  const stepUp = requireStepUp(guard.context);
  if (!stepUp.ok) return stepUp.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);

  const body = await request.json().catch(() => null);
  const parsed = refundSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_REFUND_REQUEST,
      parsed.error.flatten(),
    );
  }

  const idKey = `admin:refund:${parsed.data.idempotencyKey}`;

  try {
    const updated = await reservationCommand(idKey, parsed.data, id, (tx) =>
      issueRefundAdmin(
        id,
        parsed.data.version,
        parsed.data,
        guard.context.user.id,
        guard.context.role,
        tx,
      ),
    );

    return apiOk(updated, { status: 201, noCache: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_ISSUE_REFUND;
    const status = message.includes(ERROR_CODES.VERSION_CONFLICT) ? 409 : 400;
    return apiFail(status, message);
  }
}
