import type {
  CancellationWorkedExampleInput,
  CancellationWorkedExampleResult,
  PricingWorkedExampleInput,
  PricingWorkedExampleResult,
} from '@/types/settings-admin.types';

const roundToNaira = (minor: number) => Math.round(minor / 100) * 100;

/**
 * Calculates pricing breakdown for a sample stay under given tax, service charge, and levy rules.
 */
export function calculatePricingWorkedExample(
  input: PricingWorkedExampleInput,
): PricingWorkedExampleResult {
  const {
    sampleNights,
    samplePricePerNightMinor,
    taxBps,
    serviceChargeBps,
    priceDisplayIncludesTax,
    otherLevy,
  } = input;

  const roomSubtotalMinor = sampleNights * samplePricePerNightMinor;
  const serviceChargePercent = serviceChargeBps / 100;
  const taxPercent = taxBps / 100;

  const serviceChargeMinor = Math.round(
    (roomSubtotalMinor * serviceChargePercent) / 100,
  );
  const levyMinor = otherLevy ? otherLevy.amountMinor : 0;

  const taxable = roomSubtotalMinor + serviceChargeMinor + levyMinor;
  const rate = taxPercent / 100;

  const taxMinor = priceDisplayIncludesTax
    ? Math.round(taxable - taxable / (1 + rate))
    : Math.round(taxable * rate);

  const totalMinor = priceDisplayIncludesTax ? taxable : taxable + taxMinor;

  return {
    nights: sampleNights,
    pricePerNightMinor: samplePricePerNightMinor,
    subtotalMinor: roomSubtotalMinor,
    serviceChargeMinor,
    serviceChargePercent,
    taxMinor,
    taxPercent,
    taxIncluded: priceDisplayIncludesTax,
    levyMinor,
    levyLabel: otherLevy?.label ?? null,
    totalMinor,
  };
}

/**
 * Preset configuration for standard cancellation policy types.
 */
export const CANCELLATION_PRESETS: Record<
  'flexible' | 'moderate' | 'strict' | 'non_refundable',
  {
    freeCancellationHours: number;
    refundBpsAfterWindow: number;
    description: string;
  }
> = {
  flexible: {
    freeCancellationHours: 24,
    refundBpsAfterWindow: 0,
    description:
      'Free cancellation up to 24 hours before check-in. No refund thereafter.',
  },
  moderate: {
    freeCancellationHours: 72,
    refundBpsAfterWindow: 0,
    description:
      'Free cancellation up to 72 hours (3 days) before check-in. No refund thereafter.',
  },
  strict: {
    freeCancellationHours: 168,
    refundBpsAfterWindow: 0,
    description:
      'Free cancellation up to 168 hours (7 days) before check-in. No refund thereafter.',
  },
  non_refundable: {
    freeCancellationHours: 0,
    refundBpsAfterWindow: 0,
    description:
      'Non-refundable under all circumstances. No free cancellation window.',
  },
};

/**
 * Generates worked refund example for stays starting in 2, 5, and 10 days.
 */
export function calculateCancellationWorkedExample(
  input: CancellationWorkedExampleInput,
): CancellationWorkedExampleResult {
  const { policyType, freeCancellationHours, refundBpsAfterWindow } = input;
  const samplePaidMinor = input.samplePaidMinor ?? 15000000; // ₦150,000
  const refundPercentAfterWindow = refundBpsAfterWindow / 100;

  const now = new Date();
  const testDays = [2, 5, 10];

  const examples = testDays.map((daysAhead) => {
    const checkIn = new Date(now.getTime() + daysAhead * 24 * 3600 * 1000);
    checkIn.setHours(14, 0, 0, 0); // 14:00 standard check-in

    const deadline = new Date(
      checkIn.getTime() - freeCancellationHours * 3600 * 1000,
    );
    const inFreeWindow =
      policyType !== 'non_refundable' &&
      freeCancellationHours > 0 &&
      deadline.getTime() > now.getTime();

    let refundMinor = 0;
    let ruleExplanation = '';

    if (policyType === 'non_refundable') {
      refundMinor = 0;
      ruleExplanation = 'Non-refundable reservation. 0% refund.';
    } else if (inFreeWindow) {
      refundMinor = samplePaidMinor;
      ruleExplanation = `Within free cancellation window (ended ${deadline.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}). 100% refund.`;
    } else {
      refundMinor = roundToNaira(
        (samplePaidMinor * refundPercentAfterWindow) / 100,
      );
      ruleExplanation = `Free cancellation window closed. ${refundPercentAfterWindow}% refund policy applies.`;
    }

    const retainedMinor = samplePaidMinor - refundMinor;

    return {
      daysAhead,
      checkInDate: checkIn.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      deadlineDisplay: deadline.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      inFreeWindow,
      refundMinor,
      retainedMinor,
      ruleExplanation,
    };
  });

  let plainSummary = '';
  if (policyType === 'non_refundable') {
    plainSummary = 'Guests receive no refund if they cancel at any point.';
  } else if (freeCancellationHours > 0) {
    const days = Math.round(freeCancellationHours / 24);
    plainSummary = `Guests can cancel for free up to ${freeCancellationHours} hours (${days} day${days === 1 ? '' : 's'}) before 14:00 check-in. After that, ${refundPercentAfterWindow > 0 ? `${refundPercentAfterWindow}% is refunded` : 'nothing is refunded'}.`;
  } else {
    plainSummary = `No free cancellation window. After booking, ${refundPercentAfterWindow}% is refunded.`;
  }

  return {
    policyType,
    freeCancellationHours,
    refundPercentAfterWindow,
    samplePaidMinor,
    examples,
    plainSummary,
  };
}

/**
 * Checks for contradictions between policy description text and structured numbers.
 */
export function checkPolicyTextContradictions(
  policyText: string | null | undefined,
  freeHours: number,
  refundBps: number,
): string | null {
  if (!policyText) return null;
  const lower = policyText.toLowerCase();

  const hourMatches = lower.match(/(\d+)\s*hours?/);
  if (hourMatches && hourMatches[1]) {
    const hours = parseInt(hourMatches[1], 10);
    if (hours !== freeHours && hours > 0) {
      return `Notice: The text mentions "${hours} hours", but the structured free cancellation window is set to ${freeHours} hours.`;
    }
  }

  const percentMatches = lower.match(/(\d+)%/);
  if (percentMatches && percentMatches[1]) {
    const pct = parseInt(percentMatches[1], 10);
    const expected = refundBps / 100;
    if (pct !== expected && pct !== 100 && pct !== 0) {
      return `Notice: The text mentions "${pct}%", but the structured after-window refund is set to ${expected}%.`;
    }
  }

  return null;
}
