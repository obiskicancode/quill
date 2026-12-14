import { addDays, nightsBetween, zonedClock } from '@/lib/dates';
import { isWeekendNight } from '@/lib/rate-resolution';
import type { ISODate } from '@/types/dates.types';
import type {
  AvailabilityMap,
  AvailabilityRoom,
  DateSuggestion,
  StayParams,
} from '@/types/rooms.types';

import { countAvailableRoomsForStays } from '../db/repositories/rooms.repo';

function countWeekendNights(checkIn: ISODate, nights: number): number {
  let weekends = 0;
  for (let i = 0; i < nights; i++) {
    if (isWeekendNight(addDays(checkIn, i))) weekends++;
  }
  return weekends;
}

function totalFor(
  room: AvailabilityRoom,
  nights: number,
  weekends: number,
): number {
  return (
    room.basePriceNgn * (nights - weekends) +
    (room.weekendPriceNgn ?? room.basePriceNgn) * weekends
  );
}

/** Checks eligible room types and offers up to three nearby dates for sold-out rooms. */
export async function fetchAvailability(
  stay: StayParams,
  rooms: AvailabilityRoom[],
  excludeReservationId?: string,
): Promise<AvailabilityMap> {
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const result: AvailabilityMap = {};
  const eligible: AvailabilityRoom[] = [];
  for (const room of rooms) {
    if (stay.adults > room.maxAdults || stay.children > room.maxChildren) {
      result[room.id] = {
        status: 'over-capacity',
        maxAdults: room.maxAdults,
        maxChildren: room.maxChildren,
      };
    } else if (!room.showPrice) {
      result[room.id] = { status: 'on-request' };
    } else if (nights < room.minStayNights) {
      result[room.id] = {
        status: 'min-stay',
        minNights: room.minStayNights,
        suggestedCheckOut: addDays(stay.checkIn, room.minStayNights),
      };
    } else {
      eligible.push(room);
    }
  }
  if (!eligible.length) return result;

  const [availability] = await countAvailableRoomsForStays(
    eligible.map((room) => room.id),
    [stay],
    excludeReservationId,
  );
  const soldOut = eligible.filter((room) => !availability.has(room.id));
  const today = zonedClock().today;
  const nearby = soldOut.length
    ? [-2, -1, 1, 2, 3]
        .map((offset) => addDays(stay.checkIn, offset))
        .filter((date) => date >= today)
        .map((checkIn) => ({
          checkIn,
          checkOut: addDays(checkIn, nights),
          weekendNights: countWeekendNights(checkIn, nights),
        }))
    : [];
  const nearbyCounts = await countAvailableRoomsForStays(
    soldOut.map((room) => room.id),
    nearby,
    excludeReservationId,
  );

  const weekendNights = countWeekendNights(stay.checkIn, nights);
  for (const room of eligible) {
    const remaining = availability.get(room.id);
    if (!remaining) {
      const suggestions: DateSuggestion[] = [];
      for (const [index, date] of nearby.entries()) {
        if (!nearbyCounts[index].has(room.id)) continue;
        suggestions.push({
          checkIn: date.checkIn,
          checkOut: date.checkOut,
          totalNgn: totalFor(room, nights, date.weekendNights),
        });
        if (suggestions.length === 3) break;
      }
      result[room.id] = { status: 'sold-out', suggestions };
      continue;
    }

    const totalNgn = totalFor(room, nights, weekendNights);
    result[room.id] = {
      status: 'available',
      remaining,
      nights,
      totalNgn,
      averageNgn: Math.round(totalNgn / nights),
      weekendNights: room.weekendPriceNgn !== null ? weekendNights : 0,
    };
  }
  return result;
}
