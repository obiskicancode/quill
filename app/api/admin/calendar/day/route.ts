import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { hotelClock } from '@/lib/dates';
import { getCalendarDayData } from '@/lib/db/repositories/calendar-admin.repo';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { calendarDayQuerySchema } from '@/schemas/calendar.schema';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, {
    permission: 'calendar.view',
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const parsed = calendarDayQuerySchema.safeParse({
    date: url.searchParams.get('date') || undefined,
  });

  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_DATE_PARAMETER,
      parsed.error.flatten(),
    );
  }

  const settings = await getHotelSettings();
  const timezone = settings?.timezone || 'Africa/Lagos';
  const { today } = hotelClock(new Date(), timezone);

  const date = parsed.data.date || today;

  try {
    const dayData = await getCalendarDayData(date);
    return apiOk(dayData, { noCache: true });
  } catch (error) {
    logger.error('api.request_failed', {
      error: error,
      route: '/api/admin/calendar/day',
      operation: 'GET',
    });

    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_LOAD_DAY_DATA;
    return apiFail(500, message);
  }
}
