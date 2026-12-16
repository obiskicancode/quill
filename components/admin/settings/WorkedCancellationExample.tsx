'use client';

import { AlertCircle, ShieldAlert } from 'lucide-react';
import { useMemo } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMinorExact } from '@/lib/format';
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
          className="border-warning/40 bg-warning/10 text-warning"
        >
          <AlertCircle className="size-4 text-warning" aria-hidden />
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
            <ShieldAlert className="size-5 text-brand-ink" aria-hidden />
            <h3 className="font-display text-body font-semibold">
              Plain-Language Policy Summary
            </h3>
          </div>
          <p className="mt-1 text-small text-muted-foreground">
            {worked.plainSummary}
          </p>
        </div>

        <div className="mt-5 overflow-x-auto">
          <Table
            className="w-full text-left text-small"
            aria-label="Cancellation refund simulation"
          >
            <TableHeader>
              <TableRow className="border-b border-line text-caption text-muted-foreground uppercase">
                <TableHead scope="col" className="py-2.5 pr-4 font-semibold">
                  Stay Starts
                </TableHead>
                <TableHead scope="col" className="px-4 py-2.5 font-semibold">
                  Cancellation Deadline
                </TableHead>
                <TableHead scope="col" className="px-4 py-2.5 font-semibold">
                  Refund if Cancelled Today
                </TableHead>
                <TableHead scope="col" className="px-4 py-2.5 font-semibold">
                  Hotel Retains
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line text-small">
              {worked.examples.map((ex) => (
                <TableRow
                  key={ex.daysAhead}
                  className={ex.inFreeWindow ? 'bg-primary/5' : ''}
                >
                  <TableCell className="py-2.5 pr-4 font-medium">
                    In {ex.daysAhead} days ({ex.checkInDate})
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono text-caption text-muted-foreground">
                    {ex.deadlineDisplay}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono font-semibold">
                    <span
                      className={
                        ex.refundMinor > 0
                          ? 'text-brand-ink'
                          : 'text-muted-foreground'
                      }
                    >
                      {formatMinorExact(ex.refundMinor)}
                    </span>
                    <span className="block font-sans text-caption font-normal text-muted-foreground">
                      {ex.inFreeWindow
                        ? '100% (Free window)'
                        : `${worked.refundPercentAfterWindow}%`}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono text-muted-foreground">
                    {formatMinorExact(ex.retainedMinor)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
