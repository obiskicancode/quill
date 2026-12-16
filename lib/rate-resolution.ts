/**
 * Nightly rate resolution for inventory pricing. Rates are integer minor units
 * (kobo); percentage adjustments are stored as basis points and fixed or amount
 * adjustments are applied to the weekend-aware starting rate.
 */
import { fromISO } from '@/lib/dates';
import { formatMinorDigits } from '@/lib/format';
import type {
  NightRateResolution,
  RateRuleLike,
} from '@/types/inventory.types';

/**
 * Converts a naira amount to integer kobo. Accepts formatted strings with
 * commas; invalid or negative input becomes `0` so callers never price below
 * zero by accident.
 */
export function nairaToMinor(value: string | number): number {
  if (typeof value === 'number') {
    if (isNaN(value) || value < 0) return 0;
    return Math.round(value * 100);
  }
  const cleaned = value.replace(/,/g, '').trim();
  const num = parseFloat(cleaned);
  if (isNaN(num) || num < 0) return 0;
  return Math.round(num * 100);
}

/** Formats integer kobo as naira digits, optionally with two decimals. */
export function minorToNaira(
  minor: number | null | undefined,
  includeDecimals = false,
): string {
  if (minor === null || minor === undefined || isNaN(minor)) return '0';
  return formatMinorDigits(minor, includeDecimals);
}

/** Converts a percentage to basis points, rounded to an integer. */
export function percentageToBps(percent: number): number {
  if (isNaN(percent)) return 0;
  return Math.round(percent * 100);
}

export function bpsToPercentage(bps: number): number {
  if (isNaN(bps)) return 0;
  return bps / 100;
}

/** Friday and Saturday nights use the weekend rate. */
export function isWeekendNight(dateStr: string): boolean {
  const day = fromISO(dateStr).getDay();
  return day === 5 || day === 6;
}

/**
 * Resolves one night's rate by choosing the highest-priority eligible rule for
 * the room type and date. Ties favour a room-specific rule, then the largest
 * absolute adjustment. Returns the winning rule so callers can explain the
 * price; `stayNights` is used by minimum and maximum-stay rules.
 */
export function resolveNightlyRate(params: {
  roomTypeId: string;
  date: string;
  basePriceMinor: number;
  weekendPriceMinor: number | null;
  stayNights?: number;
  activeRules: RateRuleLike[];
}): NightRateResolution {
  const {
    roomTypeId,
    date,
    basePriceMinor,
    weekendPriceMinor,
    stayNights = 1,
    activeRules,
  } = params;

  const weekend = isWeekendNight(date);
  const startingRate =
    weekend && weekendPriceMinor !== null ? weekendPriceMinor : basePriceMinor;

  // Native Javascript getDay: 0=Sun, 1=Mon, ..., 5=Fri, 6=Sat
  const dayOfWeek = fromISO(date).getDay();

  const eligibleRules = activeRules.filter((rule) => {
    if (!rule.isActive) return false;
    // Old invalid rows remain in admin for correction but must not sell a free
    // room in place of a negative configured rate.
    if (rule.adjustmentType === 'fixed_price' && rule.adjustmentValue < 0)
      return false;
    if (
      rule.adjustmentType === 'percent_markup' &&
      rule.adjustmentValue < -10_000
    )
      return false;

    if (rule.roomTypeId !== null && rule.roomTypeId !== roomTypeId) {
      return false;
    }

    // Date range match (inclusive lexical match string comparison)
    if (date < rule.startDate || date > rule.endDate) {
      return false;
    }

    // Days of week match (expects JS structure matching 0=Sun, 6=Sat)
    if (rule.daysOfWeek && rule.daysOfWeek.length > 0) {
      if (!rule.daysOfWeek.includes(dayOfWeek)) {
        return false;
      }
    }

    if (rule.minNights !== null && stayNights < rule.minNights) {
      return false;
    }

    if (rule.maxNights !== null && stayNights > rule.maxNights) {
      return false;
    }

    return true;
  });

  if (eligibleRules.length === 0) {
    return {
      date,
      resolvedRateMinor: startingRate,
      baseRateMinor: startingRate,
      isWeekend: weekend,
      winningRule: null,
    };
  }

  const rateFor = (rule: RateRuleLike): number => {
    switch (rule.adjustmentType) {
      case 'fixed_price':
        return Math.max(0, rule.adjustmentValue);
      case 'percent_markup':
        return Math.max(
          0,
          Math.round((startingRate * (10_000 + rule.adjustmentValue)) / 10_000),
        );
      case 'amount_markup':
        return Math.max(0, startingRate + rule.adjustmentValue);
    }
  };

  // Compare the actual effect in kobo, not raw values in mixed units.
  eligibleRules.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const specificity =
      Number(b.roomTypeId !== null) - Number(a.roomTypeId !== null);
    if (specificity) return specificity;
    const effect =
      Math.abs(rateFor(b) - startingRate) - Math.abs(rateFor(a) - startingRate);
    return effect || a.id.localeCompare(b.id);
  });
  const winningRule = eligibleRules[0];
  const calculatedRate = rateFor(winningRule);

  return {
    date,
    resolvedRateMinor: calculatedRate,
    baseRateMinor: startingRate,
    isWeekend: weekend,
    winningRule: {
      id: winningRule.id,
      name: winningRule.name,
      adjustmentType: winningRule.adjustmentType,
      adjustmentValue: winningRule.adjustmentValue,
      priority: winningRule.priority,
    },
  };
}
