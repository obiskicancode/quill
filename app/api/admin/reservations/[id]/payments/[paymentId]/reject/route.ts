import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { reservationCommand } from '@/lib/db/transaction';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { verifyBankTransfer } from '@/lib/reservations/admin-commands';
import { verifyTransferSchema } from '@/schemas/reservation.schema';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; paymentId: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'payments.verify',
  });
  if (!guard.ok) return guard.response;

  const { id, paymentId } = await params;
  if (!id || !paymentId) {
    return apiFail(400, ERROR_MESSAGES.MISSING_PAYMENT_ID);
  }

  const body = await request.json().catch(() => null);
  const parsed = verifyTransferSchema.safeParse(body);
  if (!parsed.success || parsed.data.action !== 'reject') {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_REJECTION_PAYLOAD,
      parsed.success ? undefined : parsed.error.flatten(),
    );
  }

  const idKey = `admin:reject:${parsed.data.idempotencyKey}`;

  try {
    const updated = await reservationCommand(
      idKey,
      { ...parsed.data, paymentId },
      id,
      (tx) =>
        verifyBankTransfer(
          id,
          paymentId,
          'reject',
          parsed.data.version,
          undefined,
          parsed.data.rejectionReason,
          parsed.data.note,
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
        : ERROR_MESSAGES.FAILED_TO_REJECT_TRANSFER;
    return apiFail(400, message);
  }
}
