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

import { apiClient } from '@/app/api/axiosInstance';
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
import { toast } from '@/components/ui/toast';

interface LogItem {
  id: string;
  templateKey: string;
  channel: string;
  recipientMasked: string;
  recipientFull: string;
  subject?: string | null;
  status: 'queued' | 'sent' | 'failed';
  attempts: number;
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
      const res = await apiClient(
        `/api/admin/notifications/log/${id}/retry`.replace(/^\/api(?=\/)/, ''),
        { method: 'POST', validateStatus: () => true },
      );
      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Retry failed',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({
        title: 'Retry queued',
        description: data.message,
        type: 'success',
      });
      router.refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Could not contact server.',
        type: 'error',
      });
    } finally {
      setRetryingId(null);
    }
  }

  async function handleBulkRetry() {
    setIsBulkRetrying(true);
    try {
      const res = await apiClient(
        '/api/admin/notifications/log/retry-failed'.replace(/^\/api(?=\/)/, ''),
        {
          method: 'POST',
          data: {
            channel: currentChannel !== 'all' ? currentChannel : undefined,
          },
          validateStatus: () => true,
        },
      );

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Bulk retry failed',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({
        title: 'Bulk retry finished',
        description: data.message,
        type: 'success',
      });
      setBulkRetryOpen(false);
      router.refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to process bulk retry.',
        type: 'error',
      });
    } finally {
      setIsBulkRetrying(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Filter Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-h3 font-bold">Delivery Log</h2>
          <p className="text-small text-muted-foreground">
            Audit history of all queued, delivered and failed notification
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-card p-3 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          <Filter className="size-3.5" /> Filters:
        </div>

        <div className="w-36">
          <Select
            value={currentStatus}
            onValueChange={(val) => val && updateQuery('status', val)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="queued">Queued</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="w-36">
          <Select
            value={currentChannel}
            onValueChange={(val) => val && updateQuery('channel', val)}
          >
            <SelectTrigger className="h-9 text-xs">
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
            className="h-9 px-2 text-xs"
          >
            Clear filters
          </Button>
        )}
      </div>

      {/* Table */}
      <Card className="overflow-hidden rounded-card border border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table
            className="w-full text-left text-sm"
            aria-label="Notification delivery log"
          >
            <thead>
              <tr className="border-b border-line bg-paper/50 text-xs text-muted-foreground uppercase">
                <th scope="col" className="px-4 py-3 font-semibold">
                  Time
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Template
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Channel
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Recipient
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Attempts
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-small">
              {logs.map((log) => {
                const isRevealed = Boolean(revealedIds[log.id]);

                return (
                  <tr
                    key={log.id}
                    className="transition-colors hover:bg-paper/40"
                  >
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>

                    <td className="px-4 py-3 font-medium">
                      <div>
                        <span>{log.templateKey}</span>
                        {log.reservationRef && (
                          <Link
                            href={`/admin/reservations/${log.reservationId}`}
                            className="block font-mono text-xs text-primary underline"
                          >
                            Ref: {log.reservationRef}
                          </Link>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                      {log.channel}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="flex items-center gap-1.5">
                        <span>
                          {isRevealed ? log.recipientFull : log.recipientMasked}
                        </span>
                        <button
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
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      {log.status === 'sent' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                          <CheckCircle2 className="size-3" /> Sent
                        </span>
                      )}
                      {log.status === 'queued' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                          <Clock className="size-3" /> Queued
                        </span>
                      )}
                      {log.status === 'failed' && (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                            <AlertCircle className="size-3" /> Failed
                          </span>
                          {log.error && (
                            <p
                              className="mt-0.5 max-w-xs truncate font-mono text-xs text-destructive"
                              title={log.error}
                            >
                              {log.error}
                            </p>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs">
                      {log.attempts} / 5
                    </td>

                    <td className="px-4 py-3 text-right">
                      {log.status === 'failed' && log.attempts < 5 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={retryingId === log.id}
                          onClick={() => handleRetry(log.id)}
                          className="h-8 text-xs font-semibold"
                        >
                          Retry
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}

              {logs.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No notification logs found matching filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-muted-foreground">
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
                className="h-8 text-xs"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => updateQuery('page', String(pagination.page + 1))}
                className="h-8 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Bulk Retry Confirmation Dialog */}
      <Dialog open={bulkRetryOpen} onOpenChange={setBulkRetryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Retry All Failed Notifications?</DialogTitle>
            <DialogDescription>
              This will re-queue all failed notifications matching the current
              filter that have not exceeded the 5-attempt limit. Messages that
              have already succeeded will not be duplicated.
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
