'use client';

import { useState } from 'react';

import { Calendar } from '@/components/ui/calendar';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  addDays,
  addMonths,
  formatLong,
  formatMonthYear,
  formatShort,
  fromISO,
  nightsBetween,
  startOfMonth,
  todayISO,
  toISO,
} from '@/lib/dates';
import type { DateRange } from '@/types/dates.types';

interface DatePickerProps {
  value: DateRange;
  onChange: (next: DateRange) => void;
  monthsShown: 1 | 2;
  maxMonthsAhead?: number;
}

/** Booking rules stay here; Calendar owns navigation and keyboard focus. */
export function DatePicker({
  value: { checkIn, checkOut },
  onChange,
  monthsShown,
  maxMonthsAhead = 18,
}: DatePickerProps) {
  const today = todayISO();
  const minMonth = startOfMonth(today);
  const maxMonth = addMonths(minMonth, maxMonthsAhead);
  const lastDay = addDays(addMonths(maxMonth, 1), -1);
  const [month, setMonth] = useState(() => fromISO(checkIn ?? today));
  const guidance = !checkIn
    ? ERROR_MESSAGES.CHECKIN_REQUIRED
    : !checkOut
      ? `Check-in ${formatShort(checkIn)}. Now choose your check-out date.`
      : `${formatShort(checkIn)} to ${formatShort(checkOut)}, ${nightsBetween(checkIn, checkOut)} ${nightsBetween(checkIn, checkOut) === 1 ? 'night' : 'nights'}.`;

  return (
    <div className="@container min-w-0">
      <p aria-live="polite" className="mb-3 text-small font-medium">
        {guidance}
      </p>
      <Calendar
        mode="range"
        min={1}
        month={month}
        onMonthChange={setMonth}
        startMonth={fromISO(minMonth)}
        endMonth={fromISO(maxMonth)}
        numberOfMonths={monthsShown}
        weekStartsOn={1}
        showOutsideDays={false}
        today={fromISO(today)}
        disabled={[{ before: fromISO(today) }, { after: fromISO(lastDay) }]}
        selected={
          checkIn
            ? {
                from: fromISO(checkIn),
                to: checkOut ? fromISO(checkOut) : undefined,
              }
            : undefined
        }
        onSelect={(_range, day, modifiers) => {
          if (modifiers.disabled) return;
          const iso = toISO(day);
          onChange(
            !checkIn || checkOut || iso <= checkIn
              ? { checkIn: iso, checkOut: null }
              : { checkIn, checkOut: iso },
          );
        }}
        labels={{
          labelDayButton: (day) => {
            const iso = toISO(day);
            return `${formatLong(iso)}${iso === checkIn ? ', check-in' : ''}${iso === checkOut ? ', check-out' : ''}`;
          },
        }}
        formatters={{ formatCaption: (date) => formatMonthYear(toISO(date)) }}
        className="w-full bg-transparent p-0 [--cell-radius:9999px] [--cell-size:min(2.75rem,14cqi)]"
        classNames={{
          root: 'w-full',
          months:
            monthsShown === 2 ? 'relative grid grid-cols-2 gap-8' : 'relative',
          caption_label: 'text-body font-semibold',
          day_button:
            'data-[range-start=true]:bg-ink data-[range-start=true]:text-paper data-[range-end=true]:bg-ink data-[range-end=true]:text-paper data-[range-middle=true]:bg-primary/20',
        }}
      />
    </div>
  );
}
