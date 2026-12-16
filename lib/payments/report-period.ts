import { addDays, addMonths, startOfMonth, zonedInstant } from '@/lib/dates';
import type { ISODate } from '@/types/dates.types';

export const PAYMENT_REPORT_PRESETS = [
  'today',
  '7d',
  'this_month',
  'last_month',
] as const;
export type PaymentReportPreset = (typeof PAYMENT_REPORT_PRESETS)[number];

export const PAYMENT_REPORT_LABELS: Record<PaymentReportPreset, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  this_month: 'This month',
  last_month: 'Last month',
};

export function parsePaymentReportPreset(
  value: string | null,
  fallback: PaymentReportPreset,
) {
  return PAYMENT_REPORT_PRESETS.find((preset) => preset === value) ?? fallback;
}

/** Report boundaries follow the hotel's calendar, not the staff/browser timezone. */
export function paymentReportPeriod(
  preset: PaymentReportPreset,
  today: ISODate,
  timeZone: string,
) {
  const first = startOfMonth(today);
  const after = preset === 'last_month' ? first : addDays(today, 1);
  const firstDay =
    preset === 'today'
      ? today
      : preset === '7d'
        ? addDays(today, -6)
        : preset === 'last_month'
          ? addMonths(first, -1)
          : first;
  const from = zonedInstant(firstDay, '00:00', timeZone);
  const afterLast = zonedInstant(after, '00:00', timeZone);
  const previousFrom = from - (afterLast - from);
  return {
    from: new Date(from),
    to: new Date(afterLast - 1),
    previousFrom: new Date(previousFrom),
    previousTo: new Date(from - 1),
  };
}
