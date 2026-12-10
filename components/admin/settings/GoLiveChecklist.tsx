'use client';

import Link from 'next/link';
import { cn } from 'cn';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

import { Card } from '@/components/ui/card';
import type { GoLiveChecklistResult } from '@/types/settings-admin.types';

interface GoLiveChecklistProps {
  checklist: GoLiveChecklistResult;
}

export function GoLiveChecklist({ checklist }: GoLiveChecklistProps) {
  const { readyCount, totalCount, isFullyReady, items } = checklist;

  return (
    <Card className="overflow-hidden rounded-card border border-line bg-card p-5 shadow-xs">
      <div className="flex flex-col flex-wrap gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-h3">
              Ready to go live checklist
            </span>
            {isFullyReady && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-small font-semibold text-brand-ink">
                <Sparkles className="size-3.5" aria-hidden /> All systems ready
              </span>
            )}
          </div>
          <p className="mt-0.5 text-small text-muted-foreground">
            Advisory launch health check. You can start receiving bookings once
            essential settings are configured.
          </p>
        </div>

        <div className="flex items-baseline gap-1.5 self-start sm:self-auto">
          <span className="font-display text-figure font-bold">
            {readyCount}
          </span>
          <span className="text-small font-medium text-muted-foreground">
            of {totalCount} ready
          </span>
        </div>
      </div>

      <div
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-ink/10"
        role="progressbar"
        aria-valuenow={readyCount}
        aria-valuemin={0}
        aria-valuemax={totalCount}
      >
        <div
          className={cn(
            'h-full transition-all duration-500',
            isFullyReady ? 'bg-primary' : 'bg-ink',
          )}
          style={{ width: `${Math.round((readyCount / totalCount) * 100)}%` }}
        />
      </div>

      <ul
        className="mt-5 divide-y divide-line"
        aria-label="Go-live requirements"
      >
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col flex-wrap gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              {item.isReady ? (
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-brand-ink"
                  aria-hidden
                />
              ) : (
                <AlertCircle
                  className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              )}
              <div>
                <p className="text-small font-semibold">
                  {item.label}
                  <span className="sr-only">
                    {item.isReady
                      ? ' - Status: Ready'
                      : ' - Status: Needs attention'}
                  </span>
                </p>
                {item.details && (
                  <p className="mt-0.5 text-caption text-muted-foreground">
                    {item.details}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 pl-8 sm:pl-0">
              <span
                className={cn(
                  'rounded-control px-2 py-0.5 text-caption font-semibold',
                  item.isReady
                    ? 'bg-primary/10 text-brand-ink'
                    : 'bg-muted-foreground/10 text-muted-foreground',
                )}
              >
                {item.isReady ? 'Ready' : 'Needs attention'}
              </span>

              {!item.isReady && (
                <Link
                  href={item.fixHref}
                  className="inline-flex min-h-11 items-center gap-1 text-small font-semibold text-ink underline underline-offset-4 hover:opacity-80"
                >
                  {item.fixLabel}
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
