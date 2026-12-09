'use client';

import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { formatMinor } from '@/lib/format';
import type { PaymentsBreakdownResponse } from '@/types/payments.types';

export function PaymentsBreakdown({
  breakdown,
  loading = false,
}: {
  breakdown: PaymentsBreakdownResponse | null;
  loading?: boolean;
}) {
  if (loading || !breakdown) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-44 animate-pulse rounded-card border border-line bg-card p-4"></Skeleton>
        <Skeleton className="h-44 animate-pulse rounded-card border border-line bg-card p-4"></Skeleton>
        <Skeleton className="h-44 animate-pulse rounded-card border border-line bg-card p-4"></Skeleton>
      </div>
    );
  }

  const { byMethod, byProvider, dailyStrip } = breakdown;
  const maxDailyCollected = Math.max(
    ...dailyStrip.map((d) => Math.abs(d.collectedMinor)),
    1,
  );

  const hasNegativeDays = dailyStrip.some((day) => day.collectedMinor < 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="rounded-card border border-line bg-card p-4 shadow-raised">
        <h3 className="text-small font-semibold text-ink">
          Volume by Payment Method
        </h3>
        <p className="mb-3 text-caption text-muted-foreground">
          Card, bank transfer, cash, and USSD
        </p>
        <div className="space-y-2.5">
          {byMethod.map((item) => (
            <div key={item.key} className="space-y-1">
              <div className="flex justify-between text-caption">
                <span className="font-medium text-ink">{item.label}</span>
                <span className="text-muted-foreground">
                  {formatMinor(item.amountMinor)} ({item.percent}%)
                </span>
              </div>
              <Progress value={item.percent} aria-label={item.label} />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-card border border-line bg-card p-4 shadow-raised">
        <h3 className="text-small font-semibold text-ink">
          Volume by Provider
        </h3>
        <p className="mb-3 text-caption text-muted-foreground">
          Paystack vs manual ledger entries
        </p>
        <div className="space-y-2.5">
          {byProvider.map((item) => (
            <div key={item.key} className="space-y-1">
              <div className="flex justify-between text-caption">
                <span className="font-medium text-ink">{item.label}</span>
                <span className="text-muted-foreground">
                  {formatMinor(item.amountMinor)} ({item.percent}%)
                </span>
              </div>
              <Progress value={item.percent} aria-label={item.label} />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-card border border-line bg-card p-4 shadow-raised">
        <h3 className="text-small font-semibold text-ink">
          Recent Daily Collections
        </h3>
        <p className="mb-3 text-caption text-muted-foreground">
          Daily net inflows for selected period
        </p>
        <div className="flex h-24 items-end justify-between gap-1.5 pt-2">
          {dailyStrip.map((day) => {
            const heightPercent = Math.round(
              (Math.abs(day.collectedMinor) / maxDailyCollected) *
                (hasNegativeDays ? 50 : 100),
            );
            return (
              <div
                key={day.date}
                role="img"
                aria-label={`${day.label}: ${formatMinor(day.collectedMinor)} net inflows, ${day.count} payments`}
                className="group relative flex min-w-0 flex-1 flex-col items-center gap-1"
              >
                <div className="absolute -top-8 z-10 hidden rounded-sm bg-ink px-1.5 py-0.5 text-caption whitespace-nowrap text-paper shadow-float group-hover:block">
                  {formatMinor(day.collectedMinor)} ({day.count})
                </div>
                <div className="relative h-16 w-full rounded-t-control bg-paper">
                  {hasNegativeDays && (
                    <span
                      aria-hidden
                      className="absolute inset-x-0 top-1/2 border-t border-line"
                    />
                  )}
                  <div
                    className={`absolute inset-x-0 mx-auto w-full max-w-5 rounded-control ${day.collectedMinor < 0 ? 'bg-destructive' : 'bg-primary/80'}`}
                    style={{
                      height: `${heightPercent}%`,
                      ...(day.collectedMinor < 0
                        ? { top: '50%' }
                        : { bottom: hasNegativeDays ? '50%' : 0 }),
                    }}
                  />
                </div>
                <span className="truncate text-caption text-muted-foreground">
                  {day.label.slice(0, 3)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
