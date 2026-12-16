import { addDays, cancellationDeadline, clockInstant } from '@/lib/dates';
import type { Clock, ISODate } from '@/types/dates.types';
import type { HotelPricingSettings } from '@/types/rooms.types';

type ArrivalRules = Pick<
  HotelPricingSettings,
  'sameDayCutoff' | 'bookingWindowDays'
>;

export function arrivalRestriction(
  checkIn: ISODate,
  clock: Clock,
  policy: ArrivalRules,
): 'past' | 'same-day-cutoff' | 'booking-window' | null {
  if (checkIn < clock.today) return 'past';
  const [hours, minutes] = policy.sameDayCutoff.split(':').map(Number);
  if (checkIn === clock.today && clock.minutes > hours * 60 + minutes)
    return 'same-day-cutoff';
  return checkIn > addDays(clock.today, policy.bookingWindowDays)
    ? 'booking-window'
    : null;
}

export const minimumStay = (propertyMinimum: number, roomMinimum: number) =>
  Math.max(propertyMinimum, roomMinimum);

export const allowsParty = (
  childrenAllowed: boolean | undefined,
  children: number,
) => childrenAllowed !== false || children === 0;

export function activeFreeCancellationDeadline(
  checkIn: ISODate,
  checkInTime: string,
  freeHours: number | null,
  nonRefundable: boolean,
  timeZone: string,
  clock: Clock,
) {
  if (nonRefundable || freeHours === null) return null;
  const deadline = cancellationDeadline(
    checkIn,
    checkInTime,
    freeHours,
    timeZone,
  );
  return Date.parse(deadline.instant) >= clockInstant(clock, timeZone)
    ? deadline
    : null;
}
