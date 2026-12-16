import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkOutReservation } from '@/lib/db/repositories/dashboard.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { departureSchema } from '@/schemas/departure.schema';
import type { CheckInOutResponse } from '@/types/dashboard.types';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.manage',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) {
    return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);
  }

  const parsed = departureSchema.safeParse(
    request.body ? await request.json().catch(() => null) : {},
  );
  if (!parsed.success)
    return apiFail(422, 'Check the adjustment, payer, reason and due date.');
  if (
    (parsed.data.adjustment || parsed.data.credit) &&
    guard.context.role === 'reception'
  )
    return apiFail(403, 'Manager approval required.');
  try {
    const updatedRow = await checkOutReservation(
      id,
      guard.context.user.id,
      parsed.data,
    );
    const response: CheckInOutResponse = { row: updatedRow };
    return apiOk(response);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_CHECK_OUT;
    return apiFail(400, message);
  }
}
