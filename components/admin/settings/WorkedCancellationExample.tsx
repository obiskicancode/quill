'use client';

import { AlertCircle, ShieldAlert } from 'lucide-react';
import { useMemo } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { minorToNaira } from '@/lib/rate-resolution';
import {
  calculateCancellationWorkedExample,
  checkPolicyTextContradictions,
} from '@/lib/settings/worked-examples';

interface WorkedCancellationExampleProps {
  policyType: 'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom';
  freeCancellationHours: number;
  refundBpsAfterWindow: number;
  policyText?: string | null;
}

export function WorkedCancellationExample({
  policyType,
  freeCancellationHours,
  refundBpsAfterWindow,
  policyText,
}: WorkedCancellationExampleProps) {
  const worked = useMemo(
    () =>
      calculateCancellationWorkedExample({
        policyType,
        freeCancellationHours,
        refundBpsAfterWindow,
      }),
    [policyType, freeCancellationHours, refundBpsAfterWindow],
  );

  const contradiction = useMemo(
    () =>
      checkPolicyTextContradictions(
        policyText,
        freeCancellationHours,
        refundBpsAfterWindow,
      ),
    [policyText, freeCancellationHours, refundBpsAfterWindow],
  );

  return (
    <div className="space-y-4" aria-live="polite">
      {contradiction && (
        <Alert
          variant="default"
          className="border-amber-500/40 bg-amber-500/10 text-amber-900"
        >
          <AlertCircle className="size-4 text-amber-700" aria-hidden />
          <AlertTitle className="font-semibold">
            Text & Settings Mismatch (Advisory)
          </AlertTitle>
          <AlertDescription className="mt-1 text-small">
            {contradiction}
          </AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden rounded-card border border-line bg-card p-5 shadow-xs">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-5 text-primary" aria-hidden />
            <h3 className="font-display text-base font-semibold">
              Plain-Language Policy Summary
            </h3>
          </div>
          <p className="mt-1 text-small text-muted-foreground">
            {worked.plainSummary}
          </p>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table
            className="w-full text-left text-sm"
            aria-label="Cancellation refund simulation"
          >
            <thead>
              <tr className="border-b border-line text-xs text-muted-foreground uppercase">
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Stay Starts
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Cancellation Deadline
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Refund if Cancelled Today
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Hotel Retains
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-small">
              {worked.examples.map((ex) => (
                <tr
                  key={ex.daysAhead}
                  className={ex.inFreeWindow ? 'bg-primary/5' : ''}
                >
                  <td className="py-2.5 pr-4 font-medium">
                    In {ex.daysAhead} days ({ex.checkInDate})
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                    {ex.deadlineDisplay}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold">
                    <span
                      className={
                        ex.refundMinor > 0
                          ? 'text-primary'
                          : 'text-muted-foreground'
                      }
                    >
                      ₦{minorToNaira(ex.refundMinor, true)}
                    </span>
                    <span className="block font-sans text-xs font-normal text-muted-foreground">
                      {ex.inFreeWindow
                        ? '100% (Free window)'
                        : `${worked.refundPercentAfterWindow}%`}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted-foreground">
                    ₦{minorToNaira(ex.retainedMinor, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
