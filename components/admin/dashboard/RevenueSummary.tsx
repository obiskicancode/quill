'use client';

import { TrendingDown, TrendingUp } from 'lucide-react';

import { AdminCard } from '@/components/admin/AdminCard';
import { AdminError, AdminLoading } from '@/components/admin/AdminStates';
import { Reveal } from '@/components/motion/Reveal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatMinor } from '@/lib/format';
import {
  PAYMENT_REPORT_LABELS,
  PAYMENT_REPORT_PRESETS,
} from '@/lib/payments/report-period';
import type { RevenueData, RevenueRange } from '@/types/dashboard.types';

interface RevenueSummaryProps {
  data: RevenueData | null;
  selectedRange: RevenueRange;
  isLoading: boolean;
  error: string | null;
  onRangeChange: (range: RevenueRange) => void;
  onRetry: () => void;
}

function ChangeIndicator({
  percent,
  reverse = false,
}: {
  percent: number;
  reverse?: boolean;
}) {
  const isUp = percent > 0;
  const isZero = percent === 0;

  // For cancellations, up is negative/bad, so reverse = true
  const isPositive = reverse ? !isUp : isUp;

  if (isZero) {
    return (
      <Badge variant="neutral">
        <span>0%</span>
        <span>vs prior</span>
      </Badge>
    );
  }

  const Icon = isUp ? TrendingUp : TrendingDown;

  return (
    <Badge variant={isPositive ? 'success' : 'destructive'}>
      <Icon aria-hidden="true" />
      <span>{isUp ? `+${percent}%` : `${percent}%`} vs prior</span>
    </Badge>
  );
}

export function RevenueSummary({
  data,
  selectedRange,
  isLoading,
  error,
  onRangeChange,
  onRetry,
}: RevenueSummaryProps) {
  return (
    <Reveal as="section">
      <AdminCard
        title="Revenue summary"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3 text-caption text-muted-foreground">
            <span>All amounts in Nigerian Naira (₦).</span>
            <span>Based on hotel timezone (Africa/Lagos).</span>
          </div>
        }
      >
        <Tabs
          value={selectedRange}
          onValueChange={(val) => val && onRangeChange(val as RevenueRange)}
          className="@container mb-6 gap-0"
        >
          <TabsList
            variant="line"
            aria-label="Revenue time periods"
            className="grid w-full grid-cols-2 gap-3 border-b border-line p-0 group-data-[orientation=horizontal]/tabs:h-auto @md:grid-cols-4"
          >
            {PAYMENT_REPORT_PRESETS.map((preset) => (
              <TabsTrigger
                key={preset}
                value={preset}
                className="h-auto min-h-11 px-1 pb-2.5 text-small font-semibold"
              >
                {PAYMENT_REPORT_LABELS[preset]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {isLoading ? (
          <AdminLoading label="Loading revenue data…" />
        ) : error ? (
          <AdminError
            message={error}
            action={
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Retry revenue
              </Button>
            }
          />
        ) : data ? (
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
            <div className="min-w-0 border-l-2 border-line pl-4">
              <span className="text-small font-medium text-muted-foreground">
                Payments received
              </span>
              <p className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
                {formatMinor(data.current.paymentsReceivedMinor)}
              </p>
              <div className="mt-2">
                <ChangeIndicator percent={data.changePercent.payments} />
              </div>
            </div>

            <div className="min-w-0 border-l-2 border-line pl-4">
              <span className="text-small font-medium text-muted-foreground">
                New bookings
              </span>
              <p className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
                {data.current.newBookings}
              </p>
              <div className="mt-2">
                <ChangeIndicator percent={data.changePercent.bookings} />
              </div>
            </div>

            <div className="min-w-0 border-l-2 border-line pl-4">
              <span className="text-small font-medium text-muted-foreground">
                Average nightly rate
              </span>
              <p className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
                {formatMinor(data.current.avgNightlyRateMinor)}
              </p>
              <div className="mt-2">
                <ChangeIndicator percent={data.changePercent.avgRate} />
              </div>
            </div>

            <div className="min-w-0 border-l-2 border-line pl-4">
              <span className="text-small font-medium text-muted-foreground">
                Cancellations
              </span>
              <p className="mt-2 text-figure font-semibold break-words text-ink tabular-nums">
                {data.current.cancellations}
              </p>
              <div className="mt-2">
                <ChangeIndicator
                  percent={data.changePercent.cancellations}
                  reverse
                />
              </div>
            </div>
          </div>
        ) : null}
      </AdminCard>
    </Reveal>
  );
}
