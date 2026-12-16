import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { loadStoredReservation } from '@/lib/booking/store';
import { zonedClock } from '@/lib/dates';
import { getReservationAdminDetail } from '@/lib/db/repositories/reservations.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  listAvailableRoomsForStay,
  quoteStaffDateChange,
} from '@/lib/reservations/admin-commands';
import { changeDatesQuoteSchema } from '@/schemas/reservation.schema';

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
  const parsed = changeDatesQuoteSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_DATE_CHANGE_PARAMETERS,
      parsed.error.flatten(),
    );
  }

  const res = await getReservationAdminDetail(
    id,
    zonedClock().today,
    { canViewGuestContact: false, canViewPayments: false },
    new Date(),
    guard.context.role,
  );

  if (!res) return apiFail(404, ERROR_MESSAGES.RESERVATION_NOT_FOUND);

  const { checkIn, checkOut } = parsed.data;

  try {
    const stored = await loadStoredReservation(res.reference);
    if (!stored) return apiFail(404, ERROR_MESSAGES.RESERVATION_NOT_FOUND);
    if (stored.version !== res.updatedAt)
      return apiFail(409, ERROR_MESSAGES.RESERVATION_VERSION_CONFLICT);
    if (stored.pendingChange)
      return apiFail(409, ERROR_MESSAGES.DATE_CHANGE_AWAITING_PAYMENT);
    const { quote, fingerprint } = await quoteStaffDateChange(stored, {
      checkIn,
      checkOut,
    });
    const candidateRooms = await listAvailableRoomsForStay(
      res.roomTypeId,
      checkIn,
      checkOut,
      id,
    );
    const currentRoomAvailable = candidateRooms.some(
      (room) => room.id === res.roomId,
    );

    const newTotalMinor = quote.breakdown.totalMinor;
    const currentPaid = res.amountPaidMinor - res.amountRefundedMinor;
    const diffMinor = newTotalMinor - res.totalMinor;
    const balanceWithPaid = newTotalMinor - currentPaid;

    return apiOk({
      quote,
      fingerprint,
      version: stored.version,
      currentRoomAvailable,
      candidateRooms,
      comparison: {
        currentTotalMinor: res.totalMinor,
        newTotalMinor,
        diffMinor,
        guestOwesMinor: Math.max(0, balanceWithPaid),
        refundDueMinor: Math.max(0, -balanceWithPaid),
        noDifference: balanceWithPaid === 0,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_QUOTE_STAY_CHANGE;
    return apiFail(400, message);
  }
}
