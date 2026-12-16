/**
 * Stay pricing and validation shared by the room page and checkout quote.
 * Rates are integer minor units; weekend and seasonal uplifts are applied per
 * night before taxes, fees and extras.
 */

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  addDays,
  formatShort,
  isValidDate,
  nightsBetween,
  zonedClock,
} from '@/lib/dates';
import { formatMinor } from '@/lib/format';
import { resolveNightlyRate } from '@/lib/rate-resolution';
import type { Clock, ISODate } from '@/types/dates.types';
import type { HotelPricingSettings, RoomDetail } from '@/types/rooms.types';
import type {
  QuoteLine,
  QuoteResponse,
  StayInput,
  StayQuote,
  Violation,
} from '@/types/stay.types';

import { fetchAvailability } from './availability';
import { baseGuests, getPricingSettings } from './detail';
import {
  activeFreeCancellationDeadline,
  allowsParty,
  arrivalRestriction,
  minimumStay,
} from './stay-rules';

export { zonedClock };

function nightRate(
  room: RoomDetail,
  date: ISODate,
  hotel: HotelPricingSettings,
  nights: number,
): QuoteLine {
  const result = resolveNightlyRate({
    roomTypeId: room.id,
    date,
    basePriceMinor: room.basePriceMinor,
    weekendPriceMinor: room.weekendPriceMinor,
    stayNights: nights,
    activeRules: hotel.rateRules ?? [],
  });
  return {
    date,
    rateMinor: result.resolvedRateMinor,
    note:
      result.winningRule?.name ?? (result.isWeekend ? 'Weekend rate' : null),
  };
}

/** True when the party exceeds the room's base occupancy and an extra bed exists. */
export const needsExtraBed = (
  room: RoomDetail,
  adults: number,
  children: number,
) => room.extraBed.available && adults + children > baseGuests(room);

/** Prices every night of a stay, applying weekend and seasonal rates. */
export function priceStay(
  room: RoomDetail,
  hotel: HotelPricingSettings,
  checkIn: ISODate,
  checkOut: ISODate,
  extraBedSelected: boolean,
  clock: Clock,
): StayQuote {
  const nights = nightsBetween(checkIn, checkOut);
  const lines = Array.from({ length: nights }, (_, i) =>
    nightRate(room, addDays(checkIn, i), hotel, nights),
  );
  const roomSubtotalMinor = lines.reduce((sum, l) => sum + l.rateMinor, 0);
  const perNight = room.extraBedPriceMinor ?? 0;
  const extraBed =
    extraBedSelected && room.extraBed.available
      ? { perNightMinor: perNight, totalMinor: perNight * nights }
      : null;

  const subtotal = roomSubtotalMinor + (extraBed?.totalMinor ?? 0);
  const serviceChargeMinor = Math.round(
    (subtotal * hotel.serviceChargePercent) / 100,
  );
  const taxable = subtotal + serviceChargeMinor;
  const rate = hotel.taxPercent / 100;
  const taxIncluded = room.taxesIncluded;
  const taxMinor = taxIncluded
    ? Math.round(taxable - taxable / (1 + rate))
    : Math.round(taxable * rate);

  const freeCancellationUntil = activeFreeCancellationDeadline(
    checkIn,
    hotel.checkInTime,
    hotel.freeCancellationHours,
    hotel.nonRefundable === true,
    hotel.timeZone,
    clock,
  );

  return {
    nights,
    lines,
    roomSubtotalMinor,
    averageNightlyMinor: Math.round(roomSubtotalMinor / nights),
    extraBed,
    serviceChargePercent: hotel.serviceChargePercent,
    serviceChargeMinor,
    taxPercent: hotel.taxPercent,
    taxMinor,
    taxIncluded,
    totalMinor: taxIncluded ? taxable : taxable + taxMinor,
    freeCancellationUntil,
  };
}

/** Checks dates, guest counts and stay limits, returning every violation. */
export function validateStay(
  room: RoomDetail,
  hotel: HotelPricingSettings,
  s: StayInput & { checkIn: ISODate; checkOut: ISODate },
  clock: Clock,
): Violation[] {
  const out: Violation[] = [];
  if (!isValidDate(s.checkIn) || !isValidDate(s.checkOut))
    return [
      {
        code: ERROR_CODES.CHECKOUT_BEFORE_CHECKIN,
        message: ERROR_MESSAGES.INVALID_CALENDAR_DATE,
      },
    ];
  if (!allowsParty(hotel.childrenAllowed, s.children))
    out.push({
      code: ERROR_CODES.OVER_CAPACITY,
      message: ERROR_MESSAGES.CHILDREN_CANNOT_BE_ACCOMMODATED_AT_THIS_PROPERTY,
    });
  const minNights = minimumStay(hotel.minNights, room.minStayNights);
  const nights = nightsBetween(s.checkIn, s.checkOut);
  const guests = s.adults + s.children;
  const setCheckOut = (n: number) => ({ checkOut: addDays(s.checkIn, n) });

  if (s.checkOut <= s.checkIn) {
    out.push({
      code: ERROR_CODES.CHECKOUT_BEFORE_CHECKIN,
      message: ERROR_MESSAGES.CHECKOUT_AFTER_CHECKIN,
      fix: {
        label: `Set check-out to ${formatShort(addDays(s.checkIn, minNights))}`,
        patch: setCheckOut(minNights),
      },
    });
  } else {
    const arrival = arrivalRestriction(s.checkIn, clock, hotel);
    if (arrival === 'past') {
      out.push({
        code: ERROR_CODES.CHECKIN_PAST,
        message: ERROR_MESSAGES.CHECKIN_IN_PAST,
        fix: { label: 'Clear dates', patch: { checkIn: null, checkOut: null } },
      });
    } else if (arrival === 'same-day-cutoff') {
      out.push({
        code: ERROR_CODES.SAME_DAY_CUTOFF,
        message: ERROR_MESSAGES.SAME_DAY_CUTOFF(hotel.sameDayCutoff),
        fix: {
          label: 'Start tomorrow',
          patch: {
            checkIn: addDays(s.checkIn, 1),
            checkOut: addDays(s.checkOut, 1),
          },
        },
      });
    }
    if (nights < minNights) {
      out.push({
        code: ERROR_CODES.MIN_NIGHTS,
        message: ERROR_MESSAGES.MIN_NIGHTS(minNights),
        fix: {
          label: `Set check-out to ${formatShort(addDays(s.checkIn, minNights))}`,
          patch: setCheckOut(minNights),
        },
      });
    }
    if (nights > hotel.maxNights) {
      out.push({
        code: ERROR_CODES.MAX_NIGHTS,
        message: ERROR_MESSAGES.MAX_NIGHTS(hotel.maxNights),
        fix: {
          label: `Set check-out to ${formatShort(addDays(s.checkIn, hotel.maxNights))}`,
          patch: setCheckOut(hotel.maxNights),
        },
      });
    }
    if (arrival === 'booking-window') {
      out.push({
        code: ERROR_CODES.BOOKING_WINDOW,
        message: ERROR_MESSAGES.BOOKING_WINDOW(hotel.bookingWindowDays),
        fix: { label: 'Clear dates', patch: { checkIn: null, checkOut: null } },
      });
    }
  }

  if (s.adults > room.maxAdults || s.children > room.maxChildren) {
    out.push({
      code: ERROR_CODES.OVER_CAPACITY,
      message: ERROR_MESSAGES.ROOM_CAPACITY(room.maxAdults, room.maxChildren),
      fix: {
        label: 'Use the maximum allowed',
        patch: {
          adults: Math.min(s.adults, room.maxAdults),
          children: Math.min(s.children, room.maxChildren),
        },
      },
    });
  } else if (needsExtraBed(room, s.adults, s.children) && !s.extraBed) {
    out.push({
      code: ERROR_CODES.EXTRA_BED_REQUIRED,
      message: ERROR_MESSAGES.EXTRA_BED_REQUIRED(
        guests,
        room.extraBedPriceMinor
          ? `${formatMinor(room.extraBedPriceMinor)} / night`
          : 'free',
      ),
      fix: { label: 'Add the extra bed', patch: { extraBed: true } },
    });
  }
  return out;
}

/**
 * Builds the public stay quote: validates the request, checks availability and
 * returns the priced breakdown or the reasons it cannot be booked.
 */
export async function getQuoteResponse(
  room: RoomDetail,
  input: StayInput & { checkIn: ISODate; checkOut: ISODate },
  clock: Clock,
  excludeReservationId?: string,
  settingsOverride?: HotelPricingSettings,
  options?: { staffPricing?: boolean },
): Promise<QuoteResponse> {
  if (!room.showPrice && !options?.staffPricing)
    return { status: 'on-request' };

  const hotelSettings = settingsOverride ?? (await getPricingSettings());
  const violations = validateStay(room, hotelSettings, input, clock);
  if (violations.length > 0) return { status: 'invalid', violations };

  const extraBed =
    needsExtraBed(room, input.adults, input.children) && input.extraBed;
  const stay = {
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    children: input.children,
  };
  const bookableRoom = options?.staffPricing
    ? { ...room, showPrice: true }
    : room;
  const result = (
    await fetchAvailability(stay, [bookableRoom], excludeReservationId)
  )[room.id];

  if (result.status === 'sold-out') {
    return {
      status: 'sold-out',
      suggestions: result.suggestions
        .filter((s) => !arrivalRestriction(s.checkIn, clock, hotelSettings))
        .map((s) => ({
          checkIn: s.checkIn,
          checkOut: s.checkOut,
          totalMinor: priceStay(
            room,
            hotelSettings,
            s.checkIn,
            s.checkOut,
            extraBed,
            clock,
          ).totalMinor,
        })),
    };
  }
  if (result.status === 'on-request') return { status: 'on-request' };
  if (result.status !== 'available') {
    return {
      status: 'invalid',
      violations: [
        {
          code: ERROR_CODES.OVER_CAPACITY,
          message: ERROR_MESSAGES.GROUP_UNAVAILABLE,
        },
      ],
    };
  }
  return {
    status: 'available',
    remaining: result.remaining,
    quote: priceStay(
      room,
      hotelSettings,
      input.checkIn,
      input.checkOut,
      extraBed,
      clock,
    ),
  };
}
