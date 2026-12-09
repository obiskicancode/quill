/**
 * Calendar-date helpers for the booking domain. Every date that crosses these
 * helpers is an ISO `YYYY-MM-DD` string in the hotel's local calendar, not an
 * instant; display formatting lives in `lib/format`.
 */

import { ERROR_MESSAGES } from '@/constants/error-messages';
import type { Clock, ISODate } from '@/types/dates.types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Formats a local `Date` as an ISO calendar date. */
export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses an ISO calendar date into a local `Date` at midnight. */
export function fromISO(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The server's current local calendar date as ISO. */
export const todayISO = (): ISODate => toISO(new Date());

/** Adds or subtracts whole calendar days, crossing month and year boundaries. */
export function addDays(iso: ISODate, n: number): ISODate {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** First day of the month containing `iso`. */
export const startOfMonth = (iso: ISODate): ISODate => `${iso.slice(0, 7)}-01`;

/** Number of days in the month containing `iso`. */
export function daysInMonth(iso: ISODate): number {
  const d = fromISO(startOfMonth(iso));
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** First day of the month n months away. */
export function addMonths(iso: ISODate, n: number): ISODate {
  const d = fromISO(startOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return toISO(d);
}

/** Same day-of-month n months away, clamped to the month length. */
export function shiftMonth(iso: ISODate, n: number): ISODate {
  const day = fromISO(iso).getDate();
  const first = addMonths(iso, n);
  return `${first.slice(0, 7)}-${pad(Math.min(day, daysInMonth(first)))}`;
}

/** Day of week for an ISO date, using `0 = Sunday` through `6 = Saturday`. */
export const sundayIndex = (iso: ISODate): number => fromISO(iso).getDay();

/** Number of nights between two ISO dates, using the `[a, b)` convention. */
export const nightsBetween = (a: ISODate, b: ISODate): number =>
  Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);

const shortFmt = new Intl.DateTimeFormat('en-NG', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const longFmt = new Intl.DateTimeFormat('en-NG', { dateStyle: 'full' });
const monthFmt = new Intl.DateTimeFormat('en-NG', {
  month: 'long',
  year: 'numeric',
});
const dayMonthFmt = new Intl.DateTimeFormat('en-NG', {
  day: 'numeric',
  month: 'short',
});
const dayMonthYearFmt = new Intl.DateTimeFormat('en-NG', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const weekdayFmt = new Intl.DateTimeFormat('en-NG', { weekday: 'short' });
const weekdayDayFmt = new Intl.DateTimeFormat('en-NG', {
  weekday: 'short',
  day: 'numeric',
});
const guestStampFmt = new Intl.DateTimeFormat('en-NG', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Africa/Lagos',
});

/** Compact guest date, e.g. `Thu, 12 Nov`. */
export const formatShort = (iso: ISODate) => shortFmt.format(fromISO(iso));
/** Long guest date, e.g. `Thursday, 12 November 2026`. */
export const formatLong = (iso: ISODate) => longFmt.format(fromISO(iso));
/** Month and year, e.g. `November 2026`. */
export const formatMonthYear = (iso: ISODate) => monthFmt.format(fromISO(iso));
/** Day and month, e.g. `12 Nov`. */
export const formatDayMonth = (iso: ISODate) =>
  dayMonthFmt.format(fromISO(iso));
/** Day, month and year, e.g. `12 November 2026`. */
export const formatDayMonthYear = (iso: ISODate) =>
  dayMonthYearFmt.format(fromISO(iso));
/** Weekday only, e.g. `Thu`. */
export const formatWeekday = (iso: ISODate) => weekdayFmt.format(fromISO(iso));
/** Weekday and day, e.g. `Thu 12`. */
export const formatWeekdayDay = (iso: ISODate) =>
  weekdayDayFmt.format(fromISO(iso));
/** Guest-facing date and time in the hotel's Lagos timezone. */
export const formatGuestStamp = (value: string | Date) =>
  guestStampFmt.format(value instanceof Date ? value : new Date(value));

/**
 * Current date and minutes since midnight in the hotel's timezone. Callers use
 * this instead of `new Date()` so cut-off rules and backdating checks agree
 * with the hotel's calendar rather than the server's zone.
 */
export function hotelClock(
  now: Date = new Date(),
  timeZone = 'Africa/Lagos',
): Clock {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const minutes = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
  return { today: `${get('year')}-${get('month')}-${get('day')}`, minutes };
}

/** Strict Gregorian date validation without host timezone normalization. */
export function isValidDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** A domain clock retains the instant so a repeated DST minute is unambiguous. */
export function zonedClock(
  now: Date = new Date(),
  timeZone = 'Africa/Lagos',
): Clock {
  return { ...hotelClock(now, timeZone), instantMs: now.getTime(), timeZone };
}

function wallTimeMs(instant: number, timeZone: string): number {
  const c = hotelClock(new Date(instant), timeZone);
  return Date.parse(`${c.today}T00:00:00Z`) + c.minutes * 60_000;
}

/** Earlier occurrence for folds; move forward by the gap for nonexistent local times. */
export function zonedInstant(
  date: ISODate,
  time: string,
  timeZone: string,
): number {
  if (!isValidDate(date) || !/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(time))
    throw new Error(ERROR_MESSAGES.INVALID_HOTEL_DATE_TIME);
  const wanted = Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) {
    const instant = wanted + hours * 3_600_000;
    offsets.add(wallTimeMs(instant, timeZone) - instant);
  }
  const candidates = [...offsets].map((offset) => wanted - offset);
  const exact = candidates.filter((t) => wallTimeMs(t, timeZone) === wanted);
  if (exact.length) return Math.min(...exact);
  const after = candidates
    .filter((t) => wallTimeMs(t, timeZone) > wanted)
    .sort((a, b) => wallTimeMs(a, timeZone) - wallTimeMs(b, timeZone) || a - b);
  if (!after.length)
    throw new Error(ERROR_MESSAGES.HOTEL_TIME_CANNOT_BE_RESOLVED);
  return after[0];
}

export function cancellationDeadline(
  date: ISODate,
  time: string,
  hours: number,
  timeZone: string,
) {
  const instantMs = zonedInstant(date, time, timeZone) - hours * 3_600_000;
  const c = hotelClock(new Date(instantMs), timeZone);
  return {
    date: c.today,
    time: `${pad(Math.floor(c.minutes / 60))}:${pad(c.minutes % 60)}`,
    instant: new Date(instantMs).toISOString(),
  };
}

export function clockInstant(clock: Clock, timeZone: string): number {
  return (
    clock.instantMs ??
    zonedInstant(
      clock.today,
      `${pad(Math.floor(clock.minutes / 60))}:${pad(clock.minutes % 60)}`,
      timeZone,
    )
  );
}
