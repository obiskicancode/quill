import { parseRoomQuery } from '@/lib/rooms/query';
import type { QueryPatch } from '@/lib/url-query';
import type { RoomBookingSummary } from '@/types/checkout.types';
import type { StayInput, StayPatch } from '@/types/stay.types';

type RoomOccupancy = Pick<RoomBookingSummary, 'baseGuests' | 'extraBed'>;

export function parseBookingStay(
  params: Pick<URLSearchParams, 'get'>,
  room: RoomOccupancy,
): StayInput {
  const query = parseRoomQuery(params);
  const needsExtra =
    room.extraBed.available && query.adults + query.children > room.baseGuests;
  return {
    checkIn: query.checkIn,
    checkOut: query.checkOut,
    adults: query.adults,
    children: query.children,
    extraBed: params.get('extraBed') === '0' ? false : needsExtra,
  };
}

export function bookingStayPatch(
  params: URLSearchParams,
  room: RoomOccupancy,
  patch: StayPatch,
): QueryPatch {
  const previous = parseBookingStay(params, room);
  const next = { ...previous, ...patch };
  const neededBefore =
    room.extraBed.available &&
    previous.adults + previous.children > room.baseGuests;
  const neededAfter =
    room.extraBed.available && next.adults + next.children > room.baseGuests;
  if (neededBefore !== neededAfter && patch.extraBed === undefined)
    next.extraBed = neededAfter;
  return {
    checkIn: next.checkIn,
    checkOut: next.checkOut,
    adults: next.adults,
    children: next.children,
    extraBed: neededAfter && !next.extraBed ? '0' : null,
  };
}
