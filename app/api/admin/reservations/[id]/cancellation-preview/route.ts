import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { loadStoredReservation } from '@/lib/booking/load';
import { zonedClock } from '@/lib/dates';
import { getReservationAdminDetail } from '@/lib/db/repositories/reservations.repo';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { previewCancellation } from '@/lib/manage/rules';
import { getManageSettings } from '@/lib/manage/settings';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.cancel',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);

  const settings = await getHotelSettings();
  const timezone = settings?.timezone ?? 'Africa/Lagos';
  const clock = zonedClock(new Date(), timezone);

  const res = await getReservationAdminDetail(
    id,
    clock.today,
    { canViewGuestContact: false, canViewPayments: false },
    new Date(),
    guard.context.role,
  );

  if (!res) return apiFail(404, ERROR_MESSAGES.RESERVATION_NOT_FOUND_BARE);

  const stored = await loadStoredReservation(res.reference);
  if (!stored) return apiFail(404, ERROR_MESSAGES.RESERVATION_NOT_FOUND_BARE);
  const refundResult = previewCancellation(
    stored,
    zonedClock(new Date(), stored.snapshot.times.timeZone),
    await getManageSettings(),
  );
  const netPaidMinor = Math.max(
    0,
    stored.paidMinor - stored.refundedMinor - (stored.pendingRefundMinor ?? 0),
  );

  return apiOk({
    calculatedRefundMinor: refundResult.refundMinor,
    retainedMinor: refundResult.retainedMinor,
    rule: refundResult.rule,
    maxRefundMinor: netPaidMinor,
  });
}
