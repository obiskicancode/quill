'use client';

import { useMemo } from 'react';

import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMinor } from '@/lib/format';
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
      <div className="flex flex-col flex-wrap gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="font-display text-body font-semibold">
          Worked Stay Example (3 nights @ ₦50,000/night)
        </h3>
        <span className="text-caption text-muted-foreground">
          Real-time pricing verification
        </span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <Table
          className="w-full text-left text-small"
          aria-label="Pricing comparison table"
        >
          <TableHeader>
            <TableRow className="border-b border-line text-caption text-muted-foreground uppercase">
              <TableHead scope="col" className="py-2.5 pr-4 font-semibold">
                Item
              </TableHead>
              <TableHead scope="col" className="px-4 py-2.5 font-semibold">
                Current Settings
              </TableHead>
              <TableHead scope="col" className="px-4 py-2.5 font-semibold">
                Proposed Settings
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-line text-small">
            <TableRow>
              <TableCell className="py-2.5 pr-4">
                Room subtotal (3 x ₦50,000)
              </TableCell>
              <TableCell className="px-4 py-2.5 font-mono">
                {formatMinor(current.subtotalMinor)}
              </TableCell>
              <TableCell className="px-4 py-2.5 font-mono">
                {formatMinor(proposed.subtotalMinor)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="py-2.5 pr-4">
                Service Charge ({proposed.serviceChargePercent}%)
              </TableCell>
              <TableCell className="px-4 py-2.5 font-mono">
                {formatMinor(current.serviceChargeMinor)}
              </TableCell>
              <TableCell className="px-4 py-2.5 font-mono">
                {formatMinor(proposed.serviceChargeMinor)}
              </TableCell>
            </TableRow>
            {proposed.levyMinor > 0 && (
              <TableRow>
                <TableCell className="py-2.5 pr-4">
                  Levy ({proposed.levyLabel || 'Other levy'})
                </TableCell>
                <TableCell className="px-4 py-2.5 font-mono text-muted-foreground">
                  ₦0.00
                </TableCell>
                <TableCell className="px-4 py-2.5 font-mono">
                  {formatMinor(proposed.levyMinor)}
                </TableCell>
              </TableRow>
            )}
            <TableRow>
              <TableCell className="py-2.5 pr-4">
                VAT / Tax ({proposed.taxPercent}%)
                {proposed.taxIncluded ? ' (Included)' : ' (Added)'}
              </TableCell>
              <TableCell className="px-4 py-2.5 font-mono">
                {formatMinor(current.taxMinor)}
                {current.taxIncluded && ' (inc.)'}
              </TableCell>
              <TableCell className="px-4 py-2.5 font-mono">
                {formatMinor(proposed.taxMinor)}
                {proposed.taxIncluded && ' (inc.)'}
              </TableCell>
            </TableRow>
            <TableRow className="bg-paper/60 font-semibold">
              <TableCell className="py-3 pr-4">Guest Total Due</TableCell>
              <TableCell className="px-4 py-3 font-mono">
                {formatMinor(current.totalMinor)}
              </TableCell>
              <TableCell className="px-4 py-3 font-mono">
                {formatMinor(proposed.totalMinor)}
                {diffMinor !== 0 && (
                  <span
                    className={`ml-2 text-caption ${
                      diffMinor > 0 ? 'text-success' : 'text-warning'
                    }`}
                  >
                    ({diffMinor > 0 ? '+' : ''}
                    {formatMinor(diffMinor)})
                  </span>
                )}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
