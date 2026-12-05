/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  Inbox,
  RefreshCw,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { EnquiriesFilterBar } from '@/components/admin/enquiries/EnquiriesFilterBar';
import { EnquiryBulkBar } from '@/components/admin/enquiries/EnquiryBulkBar';
import { EnquiryStatusBadge } from '@/components/admin/enquiries/EnquiryStatusBadge';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useEnquiries,
  useEnquiryStaff,
} from '@/hooks/services/admin/use-enquiries';
import {
  EnquiryFilterState,
  EnquiryTabCounts,
} from '@/types/enquiries-admin.types';

const STATUS_TABS: Array<{
  key: string;
  label: string;
  countKey: keyof EnquiryTabCounts;
}> = [
  { key: 'new', label: 'New', countKey: 'new' },
  { key: 'replied', label: 'Replied', countKey: 'replied' },
  { key: 'converted', label: 'Converted', countKey: 'converted' },
  { key: 'closed', label: 'Closed', countKey: 'closed' },
  { key: 'all', label: 'All', countKey: 'all' },
  { key: 'spam', label: 'Spam', countKey: 'spam' },
];

export default function EnquiriesInboxPage() {
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<string>(
    searchParams.get('tab') || 'new',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { data: staffMembers = [] } = useEnquiryStaff();

  // Filters state
  const [filters, setFilters] = useState<EnquiryFilterState>({
    q: searchParams.get('q') || '',
    type: searchParams.getAll('type'),
    assignedTo: searchParams.get('assignedTo') || '',
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || '',
    checkInFrom: searchParams.get('checkInFrom') || '',
    checkInTo: searchParams.get('checkInTo') || '',
    overdue: searchParams.get('overdue') === 'true',
  });

  const [sortField, setSortField] = useState<
    'createdAt' | 'status' | 'checkIn'
  >(
    searchParams.get('sort') === 'status'
      ? 'status'
      : searchParams.get('sort') === 'checkIn'
        ? 'checkIn'
        : 'createdAt',
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(
    searchParams.get('order') === 'asc' ? 'asc' : 'desc',
  );
  const [currentPage, setCurrentPage] = useState<number>(
    parseInt(searchParams.get('page') || '1', 10),
  );
  const [pageSize, setPageSize] = useState<number>(
    parseInt(searchParams.get('pageSize') || '25', 10),
  );

  const params = new URLSearchParams();
  params.set('tab', activeTab);
  if (filters.q) params.set('q', filters.q);
  filters.type.forEach((t) => params.append('type', t));
  if (filters.assignedTo) params.set('assignedTo', filters.assignedTo);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.checkInFrom) params.set('checkInFrom', filters.checkInFrom);
  if (filters.checkInTo) params.set('checkInTo', filters.checkInTo);
  if (filters.overdue) params.set('overdue', 'true');
  params.set('sort', sortField);
  params.set('order', sortOrder);
  params.set('page', String(currentPage));
  params.set('pageSize', String(pageSize));

  const query = params.toString();
  const {
    data,
    isPending: isLoading,
    error: queryError,
    refetch,
  } = useEnquiries(query);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const counts = data?.counts ?? {
    new: 0,
    replied: 0,
    converted: 0,
    closed: 0,
    all: 0,
    spam: 0,
  };
  const error = queryError?.message;
  useEffect(() => {
    window.history.replaceState(null, '', `/admin/enquiries?${query}`);
    setSelectedIds([]);
  }, [query]);

  function handleSelectAllOnPage() {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  }

  function handleToggleRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }

  function handleTabChange(tabKey: string) {
    setActiveTab(tabKey);
    setCurrentPage(1);
    setSelectedIds([]);
  }

  function handleSortChange(field: 'createdAt' | 'status' | 'checkIn') {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  }

  function formatRelativeTime(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.round(diffMs / 60000);
    const diffHours = Math.round(diffMs / 3600000);
    const diffDays = Math.round(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  const isFiltered =
    Boolean(filters.q) ||
    filters.type.length > 0 ||
    Boolean(filters.assignedTo) ||
    Boolean(filters.from) ||
    Boolean(filters.to) ||
    Boolean(filters.checkInFrom) ||
    Boolean(filters.checkInTo) ||
    filters.overdue;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enquiries"
        description="Booking enquiries and general guest questions received from the website."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            disabled={isLoading}
            className="h-9 gap-1.5 text-xs"
          >
            <RefreshCw
              className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        }
      />

      {/* Status Tabs with Highlighted New Count */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-line pb-px">
        {STATUS_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = counts[tab.countKey];
          const isNewTab = tab.key === 'new';

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'border-brand text-brand'
                  : 'border-transparent text-muted-foreground hover:border-line hover:text-foreground'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`py-0.2 rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                  isNewTab && count > 0
                    ? 'bg-brand text-paper'
                    : isActive
                      ? 'bg-brand/10 text-brand'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters Bar */}
      <EnquiriesFilterBar
        filters={filters}
        staffMembers={staffMembers}
        onFilterChange={(next) => {
          setFilters(next);
          setCurrentPage(1);
        }}
        onClearFilters={() => {
          setFilters({
            q: '',
            type: [],
            assignedTo: '',
            from: '',
            to: '',
            checkInFrom: '',
            checkInTo: '',
            overdue: false,
          });
          setCurrentPage(1);
        }}
        totalResults={total}
      />

      {/* Table / List Container */}
      <Card className="overflow-hidden border-line bg-card shadow-sm">
        {isLoading ? (
          <div className="space-y-4 p-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-4 border-b border-line py-3 last:border-0"
              >
                <Skeleton className="size-4 rounded" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="space-y-3 p-12 text-center">
            <AlertCircle className="mx-auto size-8 text-destructive" />
            <p className="text-sm font-semibold text-foreground">{error}</p>
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="space-y-3 p-12 text-center">
            <Inbox className="mx-auto size-10 text-muted-foreground/60" />
            <h3 className="font-display text-base font-bold text-foreground">
              {isFiltered
                ? 'No enquiries match your filters'
                : 'No enquiries found'}
            </h3>
            <p className="mx-auto max-w-sm text-xs text-muted-foreground">
              {isFiltered
                ? 'Try adjusting or clearing your active filters to view other enquiries.'
                : 'Enquiries from your website booking and contact forms will appear here.'}
            </p>
            {isFiltered && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFilters({
                    q: '',
                    type: [],
                    assignedTo: '',
                    from: '',
                    to: '',
                    checkInFrom: '',
                    checkInTo: '',
                    overdue: false,
                  });
                  setCurrentPage(1);
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="sr-only">Guest enquiries list</caption>
                <thead>
                  <tr className="border-b border-line bg-muted/50 font-semibold text-muted-foreground">
                    <th scope="col" className="w-10 px-4 py-3 text-center">
                      <Checkbox
                        checked={
                          selectedIds.length === items.length &&
                          items.length > 0
                        }
                        onCheckedChange={handleSelectAllOnPage}
                        aria-label="Select all enquiries on this page"
                      />
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Guest
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Subject / Message
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Requested Stay
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Assignee
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3"
                      aria-sort={
                        sortField === 'status'
                          ? sortOrder === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSortChange('status')}
                        className="flex items-center gap-1 font-semibold hover:text-foreground"
                      >
                        Status
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right"
                      aria-sort={
                        sortField === 'createdAt'
                          ? sortOrder === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSortChange('createdAt')}
                        className="ml-auto flex items-center gap-1 font-semibold hover:text-foreground"
                      >
                        Received
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((row) => {
                    const isSelected = selectedIds.includes(row.id);
                    const isUnread = !row.readAt && row.status === 'new';

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors hover:bg-muted/60 ${
                          isSelected ? 'bg-primary/5' : ''
                        } ${isUnread ? 'bg-muted/30 font-semibold' : ''}`}
                      >
                        {/* Select Checkbox */}
                        <td className="px-4 py-3.5 text-center">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => handleToggleRow(row.id)}
                            aria-label={`Select enquiry from ${row.name}`}
                          />
                        </td>

                        {/* Guest Name & Unread Dot */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            {isUnread && (
                              <span
                                className="size-2 shrink-0 rounded-full bg-brand"
                                title="Unread enquiry"
                              />
                            )}
                            <div>
                              <Link
                                href={`/admin/enquiries/${row.id}`}
                                className="font-bold text-foreground hover:text-brand hover:underline"
                              >
                                {row.name}
                              </Link>
                              <div className="text-[11px] font-normal text-muted-foreground">
                                {row.email}
                              </div>

                              {/* Duplicate hint */}
                              {row.duplicateCount > 0 && (
                                <Link
                                  href={`/admin/enquiries?q=${encodeURIComponent(row.email)}&tab=all`}
                                  className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 hover:underline dark:text-amber-400"
                                >
                                  Also sent {row.duplicateCount} other
                                  enquiry(ies)
                                </Link>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Type Badge */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="rounded-full border border-line bg-muted px-2 py-0.5 text-[11px] font-medium capitalize">
                            {row.type}
                          </span>
                        </td>

                        {/* Subject / First Line */}
                        <td className="max-w-xs px-4 py-3.5">
                          <Link
                            href={`/admin/enquiries/${row.id}`}
                            className="block"
                          >
                            <div className="truncate font-medium text-foreground">
                              {row.subject || 'No subject'}
                            </div>
                            <div className="truncate text-[11px] font-normal text-muted-foreground">
                              {row.message}
                            </div>
                          </Link>
                        </td>

                        {/* Requested Stay */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {row.checkIn && row.checkOut ? (
                            <div>
                              <div className="flex items-center gap-1 text-xs font-medium text-foreground">
                                <Calendar className="size-3 text-muted-foreground" />
                                {row.checkIn} to {row.checkOut}
                              </div>
                              <div className="text-[11px] font-normal text-muted-foreground">
                                {row.guests ? `${row.guests} guests` : ''}{' '}
                                {row.roomTypeInterest
                                  ? `• ${row.roomTypeInterest}`
                                  : ''}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">
                              No dates
                            </span>
                          )}
                        </td>

                        {/* Assignee */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {row.assignedTo ? (
                            <span className="inline-flex items-center gap-1 text-xs text-foreground">
                              <User className="size-3 text-muted-foreground" />
                              {row.assignedTo.name}
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">
                              Unassigned
                            </span>
                          )}
                        </td>

                        {/* Status Badge & Overdue Marker */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <EnquiryStatusBadge
                            status={row.status}
                            isOverdue={row.isOverdue}
                          />
                        </td>

                        {/* Relative / Exact Received Time */}
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <time
                            dateTime={row.createdAt}
                            title={new Date(row.createdAt).toLocaleString(
                              'en-GB',
                            )}
                            className="cursor-help text-xs text-muted-foreground hover:text-foreground"
                          >
                            {formatRelativeTime(row.createdAt)}
                          </time>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="divide-y divide-line md:hidden">
              {items.map((row) => (
                <div key={row.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={selectedIds.includes(row.id)}
                        onCheckedChange={() => handleToggleRow(row.id)}
                        aria-label={`Select enquiry from ${row.name}`}
                      />
                      <div>
                        <Link
                          href={`/admin/enquiries/${row.id}`}
                          className="text-sm font-bold text-foreground hover:text-brand"
                        >
                          {row.name}
                        </Link>
                        <span className="block text-caption text-muted-foreground">
                          {row.email}
                        </span>
                      </div>
                    </div>
                    <time
                      dateTime={row.createdAt}
                      title={new Date(row.createdAt).toLocaleString('en-GB')}
                      className="text-caption text-muted-foreground"
                    >
                      {formatRelativeTime(row.createdAt)}
                    </time>
                  </div>

                  <Link
                    href={`/admin/enquiries/${row.id}`}
                    className="block space-y-1"
                  >
                    <div className="line-clamp-1 text-xs font-semibold text-foreground">
                      {row.subject || 'No subject'}
                    </div>
                    <div className="line-clamp-2 text-caption text-muted-foreground">
                      {row.message}
                    </div>
                  </Link>

                  {row.checkIn && row.checkOut && (
                    <div className="flex items-center gap-1.5 rounded bg-muted p-2 text-caption text-foreground">
                      <Calendar className="size-3 text-muted-foreground" />
                      <span>
                        {row.checkIn} to {row.checkOut} ({row.guests ?? 1}{' '}
                        guests)
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <EnquiryStatusBadge
                      status={row.status}
                      isOverdue={row.isOverdue}
                    />
                    <span className="text-caption text-muted-foreground">
                      {row.assignedTo ? row.assignedTo.name : 'Unassigned'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded border border-line bg-card px-2 py-1 text-xs"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <span className="hidden sm:inline">
                  • Showing {(currentPage - 1) * pageSize + 1} to{' '}
                  {Math.min(currentPage * pageSize, total)} of {total} enquiries
                </span>
              </div>

              <div className="ml-auto flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage <= 1 || isLoading}
                  onClick={() => setCurrentPage((prev) => prev - 1)}
                  className="h-8 px-2.5 text-xs"
                >
                  Previous
                </Button>
                <span className="text-xs font-medium text-muted-foreground">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage >= totalPages || isLoading}
                  onClick={() => setCurrentPage((prev) => prev + 1)}
                  className="h-8 px-2.5 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Bulk Action Bar */}
      <EnquiryBulkBar
        selectedIds={selectedIds}
        totalOnPage={items.length}
        staffMembers={staffMembers}
        onClearSelection={() => setSelectedIds([])}
        onRefresh={() => refetch()}
      />
    </div>
  );
}
