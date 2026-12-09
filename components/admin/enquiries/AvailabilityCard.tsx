'use client';

import {
  AlertTriangle,
  Calendar,
  CheckCircle,
  Clock,
  RefreshCw,
  XCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { useEnquiryAvailability } from '@/hooks/services/admin/use-enquiries';

interface AvailabilityCardProps {
  enquiryId: string;
  hasDates: boolean;
}

export function AvailabilityCard({
  enquiryId,
  hasDates,
}: AvailabilityCardProps) {
  const {
    data,
    isFetching: isLoading,
    error: queryError,
    refetch: checkAvailability,
  } = useEnquiryAvailability(enquiryId, hasDates);
  const error = queryError?.message;

  if (!hasDates) {
    return (
      <Card className="border-line bg-muted/50 p-4 text-caption text-muted-foreground">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-muted-foreground" />
          <span>
            No stay dates requested. Dates will be entered when converting to a
            booking.
          </span>
        </div>
      </Card>
    );
  }

  return (
    <Card className="space-y-3.5 border-line bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-small font-bold text-foreground">
            Room Availability
          </h3>
          {data?.checkedAt && (
            <span className="text-caption text-muted-foreground">
              (Live check, as of {data.checkedAt})
            </span>
          )}
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => void checkAvailability()}
          disabled={isLoading}
          className="h-7 gap-1 px-2 text-caption text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className={`size-3 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-caption text-muted-foreground">
          <Spinner className="size-4 animate-spin text-brand-ink" />
          Checking real-time inventory and pricing...
        </div>
      ) : error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-caption text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">
              {ERROR_MESSAGES.UNABLE_TO_COMPLETE_LIVE_RATE_CHECK}
            </p>
            <p className="mt-0.5 text-caption text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : data ? (
        <div className="space-y-3">
          <div
            className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
              data.isAvailable
                ? 'border-success/20 bg-success/60 text-success'
                : 'border-warning/20 bg-warning/60 text-warning'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {data.isAvailable ? (
                <CheckCircle className="mt-0.5 size-4 shrink-0 text-success" />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0 text-warning" />
              )}
              <div>
                <p className="text-caption font-bold">
                  {data.preferredRoomTypeName}
                </p>
                <p className="mt-0.5 text-caption">
                  {data.isAvailable ? (
                    <span>
                      <strong className="font-semibold">
                        {data.unitsFree} unit(s)
                      </strong>{' '}
                      available for these dates
                    </span>
                  ) : (
                    <span>Fully booked for requested stay</span>
                  )}
                </p>
              </div>
            </div>

            {data.totalNaira && (
              <div className="text-right">
                <span className="text-caption font-bold text-foreground">
                  {data.totalNaira}
                </span>
                <span className="block text-caption text-muted-foreground">
                  total stay
                </span>
              </div>
            )}
          </div>

          {data.alternatives && data.alternatives.length > 0 && (
            <div className="pt-1">
              <span className="mb-1.5 block text-caption font-semibold text-muted-foreground">
                {data.isAvailable
                  ? 'Other available room types:'
                  : 'Available alternative rooms:'}
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {data.alternatives.map((alt) => (
                  <div
                    key={alt.id}
                    className="flex items-center justify-between rounded-control border border-line bg-muted p-2 text-caption"
                  >
                    <div>
                      <span className="font-medium text-foreground">
                        {alt.name}
                      </span>
                      <span className="block text-caption text-muted-foreground">
                        {alt.unitsFree} free
                      </span>
                    </div>
                    <span className="text-caption font-semibold text-foreground">
                      {alt.totalNaira}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!data.isAvailable &&
            data.dateSuggestions &&
            data.dateSuggestions.length > 0 && (
              <div className="border-t border-line pt-1">
                <span className="mb-1.5 block text-caption font-semibold text-muted-foreground">
                  Suggested adjacent available dates:
                </span>
                <div className="space-y-1.5">
                  {data.dateSuggestions.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-control border border-line bg-muted p-2 text-caption"
                    >
                      <div className="flex items-center gap-1.5">
                        <Clock className="size-3 text-muted-foreground" />
                        <span>
                          {s.checkIn} to {s.checkOut}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-caption font-medium text-success">
                          {s.unitsFree} free
                        </span>
                        <span className="font-semibold">{s.totalNaira}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>
      ) : null}
    </Card>
  );
}
