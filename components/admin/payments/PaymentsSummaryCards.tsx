'use client';

import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Minus,
  RefreshCcw,
  XCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { formatMinorExact } from '@/lib/format';
import {
  PAYMENT_REPORT_LABELS,
  PAYMENT_REPORT_PRESETS,
  type PaymentReportPreset,
} from '@/lib/payments/report-period';
import type { PaymentSummaryResponse } from '@/types/payments.types';

export function PaymentsSummaryCards({
  summary,
  loading = false,
  onRangeShortcut,
  selectedRange,
}: {
  summary: PaymentSummaryResponse | null;
  loading?: boolean;
  onRangeShortcut?: (shortcut: PaymentReportPreset) => void;
  selectedRange?: PaymentReportPreset;
}) {
  if (loading || !summary) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="animate-pulse rounded-card border border-line bg-card p-4"
          >
            <div className="mb-2 h-4 w-24 rounded-sm bg-line"></div>
            <div className="mb-1 h-7 w-32 rounded-sm bg-line"></div>
            <div className="h-3 w-20 rounded-sm bg-line"></div>
          </div>
        ))}
      </div>
    );
  }

  const { delta } = summary;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-small">
        <span className="font-semibold text-muted-foreground">
          Summary period:
        </span>
        <div className="inline-flex flex-wrap gap-1 rounded-control border border-line bg-paper p-0.5 text-caption">
          {PAYMENT_REPORT_PRESETS.map((preset) => {
            const active = selectedRange === preset;
            return (
              <Button
                key={preset}
                type="button"
                variant={active ? 'primary' : 'ghost'}
                size="default"
                onClick={() => onRangeShortcut?.(preset)}
                className="px-3"
                aria-pressed={active}
              >
                {PAYMENT_REPORT_LABELS[preset]}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-card border border-line bg-card p-4 shadow-raised">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-caption font-semibold tracking-wider uppercase">
              Gross collected
            </span>
            <CreditCard className="size-4 text-success" />
          </div>
          <div className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
            {formatMinorExact(summary.collectedMinor)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1 text-caption">
            {delta.collectedPercent > 0 ? (
              <span className="flex items-center font-medium text-success">
                <ArrowUpRight className="size-3.5" /> +{delta.collectedPercent}%
              </span>
            ) : delta.collectedPercent < 0 ? (
              <span className="flex items-center font-medium text-destructive">
                <ArrowDownRight className="size-3.5" /> {delta.collectedPercent}
                %
              </span>
            ) : (
              <span className="flex items-center text-muted-foreground">
                <Minus className="size-3.5" /> 0%
              </span>
            )}
            <span className="text-muted-foreground">vs prior period</span>
          </div>
          <div className="mt-1 text-caption text-muted-foreground">
            Net after refunds: {formatMinorExact(summary.netRevenueMinor)}
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-4 shadow-raised">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-caption font-semibold tracking-wider uppercase">
              Refunds Issued
            </span>
            <RefreshCcw className="size-4 text-warning" />
          </div>
          <div className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
            {formatMinorExact(summary.refundsMinor)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1 text-caption">
            {delta.refundsPercent > 0 ? (
              <span className="flex items-center font-medium text-destructive">
                <ArrowUpRight className="size-3.5" /> +{delta.refundsPercent}%
              </span>
            ) : delta.refundsPercent < 0 ? (
              <span className="flex items-center font-medium text-success">
                <ArrowDownRight className="size-3.5" /> {delta.refundsPercent}%
              </span>
            ) : (
              <span className="text-muted-foreground">Unchanged</span>
            )}
            <span className="text-muted-foreground">vs prior</span>
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-4 shadow-raised">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-caption font-semibold tracking-wider uppercase">
              Pending Transfers
            </span>
            <Clock className="size-4 text-brand-ink" />
          </div>
          <div className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
            {summary.pendingTransfersCount}
          </div>
          <div className="mt-1 text-caption text-muted-foreground">
            Totaling {formatMinorExact(summary.pendingTransfersMinor)}
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-4 shadow-raised">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-caption font-semibold tracking-wider uppercase">
              Failed
            </span>
            <XCircle className="size-4 text-destructive" />
          </div>
          <div className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
            {summary.failedCount}
          </div>
          <div className="mt-1 text-caption text-muted-foreground">
            Card declines & abandoned
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-4 shadow-raised">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-caption font-semibold tracking-wider uppercase">
              Needs Reconciliation
            </span>
            <CheckCircle2 className="size-4 text-primary" />
          </div>
          <div className="mt-2 text-figure font-semibold break-words text-brand-ink tabular-nums">
            {summary.awaitingReconciledCount}
          </div>
          <div className="mt-1 text-caption text-muted-foreground">
            {formatMinorExact(summary.awaitingReconciledMinor)} in receipts and
            refunds
          </div>
        </div>
      </div>
    </div>
  );
}
