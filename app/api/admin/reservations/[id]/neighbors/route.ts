import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { zonedClock } from '@/lib/dates';
import { getReservationNeighbors } from '@/lib/db/repositories/reservations.repo';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { reservationsListQuerySchema } from '@/schemas/reservation.schema';
import type { ReservationNeighbors } from '@/types/reservation.types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.view',
  });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID);

  const url = new URL(request.url);
  const statusParam = url.searchParams.getAll('status');

  const rawParams = {
    q: url.searchParams.get('q') ?? undefined,
    status: statusParam.length > 0 ? statusParam : undefined,
    dateField: url.searchParams.get('dateField') ?? undefined,
    from: url.searchParams.get('from') ?? undefined,
    to: url.searchParams.get('to') ?? undefined,
    roomTypeId: url.searchParams.get('roomTypeId') ?? undefined,
    roomId: url.searchParams.get('roomId') ?? undefined,
    source: url.searchParams.get('source') ?? undefined,
    paymentState: url.searchParams.get('paymentState') ?? undefined,
    filter: url.searchParams.get('filter') ?? undefined,
    sort: url.searchParams.get('sort') ?? 'check_in',
    order: url.searchParams.get('order') ?? 'asc',
    page: 1,
    pageSize: 500,
  };

  const parsed = reservationsListQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return apiFail(
      400,
      ERROR_MESSAGES.INVALID_QUERY_PARAMETERS,
      parsed.error.flatten(),
    );
  }

  const settings = await getHotelSettings();
  const timezone = settings?.timezone ?? 'Africa/Lagos';
  const clock = zonedClock(new Date(), timezone);

  try {
    const neighbors = await getReservationNeighbors(
      id,
      parsed.data,
      clock.today,
    );
    return apiOk<ReservationNeighbors>(neighbors, { noCache: true });
  } catch (error) {
    logger.error(ERROR_MESSAGES.FAILED_TO_GET_RESERVATION_NEIGHBORS, {
      error: error,
    });
    return apiFail(500, ERROR_MESSAGES.FAILED_TO_GET_NEIGHBORS);
  }
}
