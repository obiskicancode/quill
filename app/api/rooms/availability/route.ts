import { type NextRequest } from 'next/server';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { isValidDate, nightsBetween, zonedClock } from '@/lib/dates';
import {
  getAvailabilityRooms,
  getHotelRow,
} from '@/lib/db/queries/content-data';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp } from '@/lib/http/request';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { fetchAvailability } from '@/lib/rooms/availability';
import { arrivalRestriction } from '@/lib/rooms/stay-rules';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Live availability for a set of rooms on the chosen dates. The card list only ever displays what this returns. */
export async function GET(req: NextRequest) {
  if (
    !(await rateLimit(`availability:${clientIp(req) ?? 'local'}`, 60, 60_000))
      .allowed
  )
    return apiFail(429, ERROR_MESSAGES.TOO_MANY_REQUESTS);
  const sp = req.nextUrl.searchParams;
  const checkIn = sp.get('checkIn');
  const checkOut = sp.get('checkOut');
  if (!checkIn || !checkOut || !ISO.test(checkIn) || !ISO.test(checkOut)) {
    return apiFail(400, ERROR_MESSAGES.CHOOSE_DATES, {
      code: ERROR_CODES.DATES_REQUIRED,
    });
  }

  if (!isValidDate(checkIn) || !isValidDate(checkOut) || checkOut <= checkIn)
    return apiFail(422, ERROR_MESSAGES.INVALID_CALENDAR_RANGE);

  const settings = await getHotelRow();
  if (!settings) return apiFail(503, ERROR_MESSAGES.AVAILABILITY_UNAVAILABLE);
  const clock = zonedClock(new Date(), settings.timezone);
  const publicPolicy = {
    clock,
    minNights: settings.minNights,
    childrenAllowed: settings.childrenAllowed,
    bookingWindowDays: settings.maxAdvanceBookingDays,
    sameDayCutoff: settings.sameDayCutoff,
  };
  if (
    nightsBetween(checkIn, checkOut) > settings.maxNights ||
    arrivalRestriction(checkIn, clock, publicPolicy)
  )
    return apiFail(422, ERROR_MESSAGES.INVALID_OR_UNSUPPORTED_STAY_DATES);
  const adults = Number(sp.get('adults') ?? 2);
  const children = Number(sp.get('children') ?? 0);
  if (
    !Number.isInteger(adults) ||
    adults < 1 ||
    !Number.isInteger(children) ||
    children < 0
  ) {
    return apiFail(400, ERROR_MESSAGES.CHECK_GUEST_COUNT, {
      code: ERROR_CODES.INVALID_GUESTS,
    });
  }

  // The client sends ids; the server decides which rooms exist and what they cost.
  const wanted = new Set(
    (sp.get('rooms') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const allRooms = await getAvailabilityRooms();
  const rooms =
    wanted.size > 0 ? allRooms.filter((r) => wanted.has(r.id)) : allRooms;
  if (rooms.length === 0)
    return apiFail(400, ERROR_MESSAGES.NO_ROOMS_FOR_DATES, {
      code: ERROR_CODES.ROOMS_REQUIRED,
    });

  try {
    const map = await fetchAvailability(
      { checkIn, checkOut, adults, children },
      rooms,
      undefined,
      publicPolicy,
    );
    return apiOk(map, { noCache: true });
  } catch (error) {
    logger.error('api.request_failed', {
      error: error,
      route: '/api/rooms/availability',
      operation: 'GET',
    });

    return apiFail(503, ERROR_MESSAGES.AVAILABILITY_UNAVAILABLE, {
      code: ERROR_CODES.UNAVAILABLE,
    });
  }
}
