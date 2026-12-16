'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Filter,
  RefreshCw,
  RotateCw,
} from 'lucide-react';
import { useState } from 'react';

import { ServiceError } from '@/app/api/services/base.service';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useRetryFailedNotifications,
  useRetryNotification,
} from '@/hooks/services/admin/use-settings';

interface LogItem {
  id: string;
  templateKey: string | null;
  channel: string;
  recipientMasked: string;
  recipientFull: string;
  subject?: string | null;
  status: 'queued' | 'submitted' | 'processing' | 'sent' | 'failed';
  attempts: number;
  providerAttempts: number;
  serviceNotificationId: string | null;
  lastAttemptAt?: string | null;
  sentAt?: string | null;
  error?: string | null;
  reservationId?: string | null;
  reservationRef?: string | null;
  createdAt: string;
}

interface DeliveryLogClientProps {
  logs: LogItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export function DeliveryLogClient({
  logs,
  pagination,
}: DeliveryLogClientProps) {
  const retryNotificationMutation = useRetryNotification();
  const retryFailedNotificationsMutation = useRetryFailedNotifications();

  const router = useRouter();
  const searchParams = useSearchParams();

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [bulkRetryOpen, setBulkRetryOpen] = useState(false);
  const [isBulkRetrying, setIsBulkRetrying] = useState(false);

  const currentStatus = searchParams.get('status') || 'all';
  const currentChannel = searchParams.get('channel') || 'all';

  function updateQuery(param: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== 'all') {
      params.set(param, value);
    } else {
      params.delete(param);
    }
    params.set('page', '1');
    router.push(`/admin/settings/notifications/log?${params.toString()}`);
  }

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleRetry(id: string) {
    setRetryingId(id);
    try {
      const res = await retryNotificationMutation.mutateAsync([id]);
      const data = res.data;

      toast.add({
        title: 'Retry queued',
        description: data.message,
        type: 'success',
      });
      router.refresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.COULD_NOT_CONTACT_SERVER,
        type: 'error',
      });
    } finally {
      setRetryingId(null);
    }
  }

  async function handleBulkRetry() {
    setIsBulkRetrying(true);
    try {
      const res = await retryFailedNotificationsMutation.mutateAsync([
        {
          channel: currentChannel !== 'all' ? currentChannel : undefined,
          templateKey: searchParams.get('templateKey') ?? undefined,
          startDate: searchParams.get('startDate') ?? undefined,
          endDate: searchParams.get('endDate') ?? undefined,
        },
      ]);

      const data = res.data;

      toast.add({
        title: 'Bulk retry finished',
        description: data.message,
        type: 'success',
      });
      setBulkRetryOpen(false);
      router.refresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_PROCESS_BULK_RETRY,
        type: 'error',
      });
    } finally {
      setIsBulkRetrying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col flex-wrap gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-h3 font-bold">Delivery Log</h2>
          <p className="text-small text-muted-foreground">
            Audit history of queued, provider-accepted and failed notification
            attempts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {logs.some((l) => l.status === 'failed') && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setBulkRetryOpen(true)}
              className="min-h-11"
            >
              <RotateCw className="mr-1.5 size-4" /> Retry all failed
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.refresh()}
            className="min-h-11"
            aria-label="Refresh log"
          >
            <RefreshCw className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-card p-3 shadow-xs">
        <div className="flex items-center gap-2 text-caption font-semibold tracking-wider text-muted-foreground uppercase">
          <Filter className="size-3.5" /> Filters:
        </div>

        <div className="w-36">
          <Select
            value={currentStatus}
            onValueChange={(val) => val && updateQuery('status', val)}
          >
            <SelectTrigger className="h-9 text-caption">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="queued">Queued locally</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="processing">Processing</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="w-36">
          <Select
            value={currentChannel}
            onValueChange={(val) => val && updateQuery('channel', val)}
          >
            <SelectTrigger className="h-9 text-caption">
              <SelectValue placeholder="Channel" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All channels</SelectItem>
              <SelectItem value="email">Email</SelectItem>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
              <SelectItem value="sms">SMS</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {(currentStatus !== 'all' || currentChannel !== 'all') && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.push('/admin/settings/notifications/log')}
            className="h-9 px-2 text-caption"
          >
            Clear filters
          </Button>
        )}
      </div>

      <Card className="overflow-hidden rounded-card border border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table
            className="w-full text-left text-small"
            aria-label="Notification delivery log"
          >
            <TableHeader>
              <TableRow className="border-b border-line bg-paper/50 text-caption text-muted-foreground uppercase">
                <TableHead scope="col" className="px-4 py-3 font-semibold">
                  Time
                </TableHead>
                <TableHead scope="col" className="px-4 py-3 font-semibold">
                  Template
                </TableHead>
                <TableHead scope="col" className="px-4 py-3 font-semibold">
                  Channel
                </TableHead>
                <TableHead scope="col" className="px-4 py-3 font-semibold">
                  Recipient
                </TableHead>
                <TableHead scope="col" className="px-4 py-3 font-semibold">
                  Status
                </TableHead>
                <TableHead scope="col" className="px-4 py-3 font-semibold">
                  API / SMTP attempts
                </TableHead>
                <TableHead
                  scope="col"
                  className="px-4 py-3 text-right font-semibold"
                >
                  Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line text-small">
              {logs.map((log) => {
                const isRevealed = Boolean(revealedIds[log.id]);

                return (
                  <TableRow
                    key={log.id}
                    className="transition-colors hover:bg-paper/40"
                  >
                    <TableCell className="px-4 py-3 font-mono text-caption whitespace-nowrap text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </TableCell>

                    <TableCell className="px-4 py-3 font-medium">
                      <div>
                        <span>{log.templateKey || 'unknown'}</span>
                        {log.reservationRef && (
                          <Link
                            href={`/admin/reservations/${log.reservationId}`}
                            className="block font-mono text-caption text-brand-ink underline"
                          >
                            Ref: {log.reservationRef}
                          </Link>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-caption font-semibold text-muted-foreground uppercase">
                      {log.channel}
                    </TableCell>

                    <TableCell className="px-4 py-3 font-mono text-caption">
                      <div className="flex items-center gap-1.5">
                        <span>
                          {isRevealed ? log.recipientFull : log.recipientMasked}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          type="button"
                          onClick={() => toggleReveal(log.id)}
                          className="inline-flex size-6 items-center justify-center rounded-control text-muted-foreground hover:text-ink"
                          aria-label={
                            isRevealed ? 'Mask recipient' : 'Reveal recipient'
                          }
                        >
                          {isRevealed ? (
                            <EyeOff className="size-3" />
                          ) : (
                            <Eye className="size-3" />
                          )}
                        </Button>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3 whitespace-nowrap">
                      {log.status === 'sent' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-caption font-semibold text-brand-ink">
                          <CheckCircle2 className="size-3" /> Sent
                        </span>
                      )}
                      {['queued', 'submitted', 'processing'].includes(
                        log.status,
                      ) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-caption font-semibold text-muted-foreground">
                          <Clock className="size-3" /> {log.status}
                        </span>
                      )}
                      {log.status === 'failed' && (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-caption font-semibold text-destructive">
                            <AlertCircle className="size-3" /> Failed
                          </span>
                          {log.error && (
                            <p
                              className="mt-0.5 max-w-xs truncate font-mono text-caption text-destructive"
                              title={log.error}
                            >
                              {log.error}
                            </p>
                          )}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3 font-mono text-caption">
                      {log.attempts} / {log.providerAttempts}
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right">
                      {log.status === 'failed' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={retryingId === log.id}
                          onClick={() => handleRetry(log.id)}
                          className="h-8 text-caption font-semibold"
                        >
                          Retry
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}

              {logs.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No notification logs found matching filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-caption text-muted-foreground">
            <span>
              Page {pagination.page} of {pagination.totalPages} (
              {pagination.total} records)
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => updateQuery('page', String(pagination.page - 1))}
                className="h-8 text-caption"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => updateQuery('page', String(pagination.page + 1))}
                className="h-8 text-caption"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Dialog open={bulkRetryOpen} onOpenChange={setBulkRetryOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Resend failed notifications?</DialogTitle>
            <DialogDescription>
              Retry up to 50 eligible failed email deliveries matching the
              current channel, template, and date filters. Messages already
              retried or no longer applicable will not be queued again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setBulkRetryOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={isBulkRetrying}
              onClick={handleBulkRetry}
            >
              Retry Failed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
