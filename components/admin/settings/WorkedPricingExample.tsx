'use client';

import { useMemo } from 'react';

import { Card } from '@/components/ui/card';
import { minorToNaira } from '@/lib/rate-resolution';
import { calculatePricingWorkedExample } from '@/lib/settings/worked-examples';

interface WorkedPricingExampleProps {
  currentTaxBps: number;
  currentServiceChargeBps: number;
  currentTaxIncluded: boolean;
  proposedTaxBps: number;
  proposedServiceChargeBps: number;
  proposedTaxIncluded: boolean;
  proposedOtherLevy?: { label: string; amountMinor: number } | null;
}

export function WorkedPricingExample({
  currentTaxBps,
  currentServiceChargeBps,
  currentTaxIncluded,
  proposedTaxBps,
  proposedServiceChargeBps,
  proposedTaxIncluded,
  proposedOtherLevy,
}: WorkedPricingExampleProps) {
  const sampleNights = 3;
  const samplePricePerNightMinor = 5000000; // ₦50,000

  const current = useMemo(
    () =>
      calculatePricingWorkedExample({
        sampleNights,
        samplePricePerNightMinor,
        taxBps: currentTaxBps,
        serviceChargeBps: currentServiceChargeBps,
        priceDisplayIncludesTax: currentTaxIncluded,
        otherLevy: null,
      }),
    [currentTaxBps, currentServiceChargeBps, currentTaxIncluded],
  );

  const proposed = useMemo(
    () =>
      calculatePricingWorkedExample({
        sampleNights,
        samplePricePerNightMinor,
        taxBps: proposedTaxBps,
        serviceChargeBps: proposedServiceChargeBps,
        priceDisplayIncludesTax: proposedTaxIncluded,
        otherLevy: proposedOtherLevy,
      }),
    [
      proposedTaxBps,
      proposedServiceChargeBps,
      proposedTaxIncluded,
      proposedOtherLevy,
    ],
  );

  const diffMinor = proposed.totalMinor - current.totalMinor;

  return (
    <Card
      className="overflow-hidden rounded-card border border-line bg-card p-5 shadow-xs"
      aria-live="polite"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="font-display text-base font-semibold">
          Worked Stay Example (3 nights @ ₦50,000/night)
        </h3>
        <span className="text-xs text-muted-foreground">
          Real-time pricing verification
        </span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table
          className="w-full text-left text-sm"
          aria-label="Pricing comparison table"
        >
          <thead>
            <tr className="border-b border-line text-xs text-muted-foreground uppercase">
              <th scope="col" className="py-2.5 pr-4 font-semibold">
                Item
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Current Settings
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Proposed Settings
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-small">
            <tr>
              <td className="py-2.5 pr-4">Room subtotal (3 x ₦50,000)</td>
              <td className="px-4 py-2.5 font-mono">
                ₦{minorToNaira(current.subtotalMinor, true)}
              </td>
              <td className="px-4 py-2.5 font-mono">
                ₦{minorToNaira(proposed.subtotalMinor, true)}
              </td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4">
                Service Charge ({proposed.serviceChargePercent}%)
              </td>
              <td className="px-4 py-2.5 font-mono">
                ₦{minorToNaira(current.serviceChargeMinor, true)}
              </td>
              <td className="px-4 py-2.5 font-mono">
                ₦{minorToNaira(proposed.serviceChargeMinor, true)}
              </td>
            </tr>
            {proposed.levyMinor > 0 && (
              <tr>
                <td className="py-2.5 pr-4">
                  Levy ({proposed.levyLabel || 'Other levy'})
                </td>
                <td className="px-4 py-2.5 font-mono text-muted-foreground">
                  ₦0.00
                </td>
                <td className="px-4 py-2.5 font-mono">
                  ₦{minorToNaira(proposed.levyMinor, true)}
                </td>
              </tr>
            )}
            <tr>
              <td className="py-2.5 pr-4">
                VAT / Tax ({proposed.taxPercent}%)
                {proposed.taxIncluded ? ' (Included)' : ' (Added)'}
              </td>
              <td className="px-4 py-2.5 font-mono">
                ₦{minorToNaira(current.taxMinor, true)}
                {current.taxIncluded && ' (inc.)'}
              </td>
              <td className="px-4 py-2.5 font-mono">
                ₦{minorToNaira(proposed.taxMinor, true)}
                {proposed.taxIncluded && ' (inc.)'}
              </td>
            </tr>
            <tr className="bg-paper/60 font-semibold">
              <td className="py-3 pr-4">Guest Total Due</td>
              <td className="px-4 py-3 font-mono">
                ₦{minorToNaira(current.totalMinor, true)}
              </td>
              <td className="px-4 py-3 font-mono">
                ₦{minorToNaira(proposed.totalMinor, true)}
                {diffMinor !== 0 && (
                  <span
                    className={`ml-2 text-xs ${
                      diffMinor > 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    ({diffMinor > 0 ? '+' : ''}₦{minorToNaira(diffMinor, true)})
                  </span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}
