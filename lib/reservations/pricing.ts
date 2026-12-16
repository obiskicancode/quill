import type { CheckoutQuoteOk, PaymentMode } from '@/types/checkout.types';

export function requiredPayment(
  totalMinor: number,
  mode: PaymentMode,
  depositPercent: number,
) {
  if (mode === 'pay_at_hotel') return 0;
  if (mode === 'full') return totalMinor;
  return Math.min(
    totalMinor,
    Math.max(1, Math.round((totalMinor * depositPercent) / 10000) * 100),
  );
}

/** Staff concessions reduce the final invoice, after property discounts and charges. */
export function staffQuote(
  quote: CheckoutQuoteOk,
  discount: { type: 'fixed' | 'percentage'; value: number } | undefined,
  depositPercent: number,
): CheckoutQuoteOk {
  if (!discount) return quote;
  const base = quote.breakdown.totalMinor;
  const amount = Math.round(
    discount.type === 'percentage'
      ? (base * discount.value) / 100
      : discount.value * 100,
  );
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > base ||
    (discount.type === 'percentage' && discount.value > 100)
  )
    throw new Error(
      'Discount must be at least one kobo and cannot exceed the stay total.',
    );
  const totalMinor = base - amount;
  const dueNowMinor = requiredPayment(
    totalMinor,
    quote.payment.mode,
    depositPercent,
  );
  return {
    ...quote,
    breakdown: {
      ...quote.breakdown,
      totalMinor,
      discount: {
        label: 'Discount',
        amountMinor: amount + (quote.breakdown.discount?.amountMinor ?? 0),
      },
    },
    payment: {
      ...quote.payment,
      totalMinor,
      dueNowMinor,
      balanceAtHotelMinor: totalMinor - dueNowMinor,
    },
  };
}
