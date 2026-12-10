'use client';

import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  Inbox,
  RefreshCw,
  User,
} from 'lucide-react';
import { useState } from 'react';

import { EnquiriesFilterBar } from '@/components/admin/enquiries/EnquiriesFilterBar';
import { EnquiryBulkBar } from '@/components/admin/enquiries/EnquiryBulkBar';
import { EnquiryStatusBadge } from '@/components/admin/enquiries/EnquiryStatusBadge';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useEnquiries,
  useEnquiryStaff,
} from '@/hooks/services/admin/use-enquiries';
import { useUrlQuery } from '@/hooks/use-url-query';
import { enquiryQueryString, parseEnquiryQuery } from '@/lib/enquiries/query';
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
  const { params: searchParams, updateQuery } = useUrlQuery();
  const view = parseEnquiryQuery(new URLSearchParams(searchParams.toString()));
  const activeTab = view.tab;
  const sortField = view.sort;
  const sortOrder = view.order;
  const currentPage = view.page;
  const pageSize = view.pageSize;
  const filters: EnquiryFilterState = {
    q: view.q ?? '',
    type: view.type ?? [],
    assignedTo: view.assignedTo ?? '',
    from: view.from ?? '',
    to: view.to ?? '',
    checkInFrom: view.checkInFrom ?? '',
    checkInTo: view.checkInTo ?? '',
    overdue: view.overdue,
  };
  const query = enquiryQueryString(view);
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({
    key: '',
    ids: [],
  });
  const selectedIds = selection.key === query ? selection.ids : [];
  function setSelectedIds(next: string[] | ((previous: string[]) => string[])) {
    setSelection((previous) => ({
      key: query,
      ids:
        typeof next === 'function'
          ? next(previous.key === query ? previous.ids : [])
          : next,
    }));
  }
  const { data: staffMembers = [] } = useEnquiryStaff();
  function setFilters(next: EnquiryFilterState) {
    updateQuery(
      { ...next, overdue: next.overdue ? 'true' : null, page: null },
      { history: next.q !== filters.q ? 'replace' : 'push' },
    );
  }
  function setCurrentPage(next: number | ((previous: number) => number)) {
    updateQuery({
      page: typeof next === 'function' ? next(currentPage) : next,
    });
  }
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
    updateQuery({ tab: tabKey === 'new' ? null : tabKey, page: null });
  }

  function handleSortChange(field: 'createdAt' | 'status' | 'checkIn') {
    updateQuery({
      sort: field,
      order: sortField === field && sortOrder === 'desc' ? 'asc' : 'desc',
      page: null,
    });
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
    <Tabs
      value={activeTab}
      onValueChange={(next) => handleTabChange(String(next))}
      className="gap-5"
    >
      <PageHeader
        title="Enquiries"
        description="Booking enquiries and general guest questions received from the website."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            disabled={isLoading}
            className="h-9 gap-1.5 text-caption"
          >
            <RefreshCw
              className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        }
      />

      <TabsList
        variant="line"
        aria-label="Enquiry status"
        className="h-auto w-full justify-start overflow-x-auto border-b border-line pb-px"
      >
        {STATUS_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = counts[tab.countKey];
          const isNewTab = tab.key === 'new';

          return (
            <TabsTrigger
              value={tab.key}
              key={tab.key}
              type="button"
              className={`flex min-h-11 items-center gap-2 border-b-2 px-4 py-2.5 text-small font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'border-primary text-brand-ink'
                  : 'border-transparent text-muted-foreground hover:border-line hover:text-foreground'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-caption font-bold tabular-nums ${
                  isNewTab && count > 0
                    ? 'bg-primary text-primary-foreground'
                    : isActive
                      ? 'bg-primary/10 text-brand-ink'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {count}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>

      <TabsContent value={activeTab} className="space-y-5">
        <EnquiriesFilterBar
          filters={filters}
          staffMembers={staffMembers}
          onFilterChange={(next) => {
            setFilters(next);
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
          }}
          totalResults={total}
        />

        <Card className="overflow-hidden border-line bg-card shadow-xs">
          {isLoading ? (
            <div
              role="status"
              aria-label="Loading enquiries"
              className="space-y-4 p-6"
            >
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-4 border-b border-line py-3 last:border-0"
                >
                  <Skeleton className="size-4 rounded-control" />
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div role="status" className="space-y-3 px-5 py-12 text-center">
              <AlertCircle className="mx-auto size-8 text-destructive" />
              <p className="text-small font-semibold text-foreground">
                {error}
              </p>
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div role="status" className="space-y-3 px-5 py-12 text-center">
              <Inbox className="mx-auto size-10 text-muted-foreground/60" />
              <h3 className="font-display text-body font-bold text-foreground">
                {isFiltered
                  ? 'No enquiries match your filters'
                  : 'No enquiries found'}
              </h3>
              <p className="mx-auto max-w-sm text-caption text-muted-foreground">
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
                  }}
                >
                  Clear Filters
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <Table className="w-full border-collapse text-left text-small">
                  <TableCaption className="sr-only">
                    Guest enquiries list
                  </TableCaption>
                  <TableHeader>
                    <TableRow className="border-b border-line bg-muted/50 font-semibold text-muted-foreground">
                      <TableHead
                        scope="col"
                        className="w-10 px-4 py-3 text-center"
                      >
                        <Checkbox
                          checked={
                            selectedIds.length === items.length &&
                            items.length > 0
                          }
                          onCheckedChange={handleSelectAllOnPage}
                          aria-label="Select all enquiries on this page"
                        />
                      </TableHead>
                      <TableHead scope="col" className="px-4 py-3">
                        Guest
                      </TableHead>
                      <TableHead scope="col" className="px-4 py-3">
                        Type
                      </TableHead>
                      <TableHead scope="col" className="px-4 py-3">
                        Subject / Message
                      </TableHead>
                      <TableHead scope="col" className="px-4 py-3">
                        Requested Stay
                      </TableHead>
                      <TableHead scope="col" className="px-4 py-3">
                        Assignee
                      </TableHead>
                      <TableHead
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
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => handleSortChange('status')}
                          className="flex items-center gap-1 font-semibold hover:text-foreground"
                        >
                          Status
                          <ArrowUpDown className="size-3" />
                        </Button>
                      </TableHead>
                      <TableHead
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
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => handleSortChange('createdAt')}
                          className="ml-auto flex items-center gap-1 font-semibold hover:text-foreground"
                        >
                          Received
                          <ArrowUpDown className="size-3" />
                        </Button>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-line">
                    {items.map((row) => {
                      const isSelected = selectedIds.includes(row.id);
                      const isUnread = !row.readAt && row.status === 'new';

                      return (
                        <TableRow
                          key={row.id}
                          className={`transition-colors hover:bg-muted/60 ${
                            isSelected ? 'bg-primary/5' : ''
                          } ${isUnread ? 'bg-muted/30 font-semibold' : ''}`}
                        >
                          <TableCell className="px-4 py-3.5 text-center">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => handleToggleRow(row.id)}
                              aria-label={`Select enquiry from ${row.name}`}
                            />
                          </TableCell>

                          <TableCell className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              {isUnread && (
                                <span
                                  className="size-2 shrink-0 rounded-full bg-primary"
                                  title="Unread enquiry"
                                />
                              )}
                              <div>
                                <Link
                                  href={`/admin/enquiries/${row.id}`}
                                  className="font-bold text-foreground hover:text-brand-ink hover:underline"
                                >
                                  {row.name}
                                </Link>
                                <div className="text-caption font-normal text-muted-foreground">
                                  {row.email}
                                </div>

                                {row.duplicateCount > 0 && (
                                  <Link
                                    href={`/admin/enquiries?q=${encodeURIComponent(row.email)}&tab=all`}
                                    className="mt-0.5 inline-flex items-center gap-1 text-caption font-semibold text-warning hover:underline"
                                  >
                                    Also sent {row.duplicateCount} other
                                    enquiry(ies)
                                  </Link>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="px-4 py-3.5 whitespace-nowrap">
                            <span className="rounded-full border border-line bg-muted px-2 py-0.5 text-caption font-medium capitalize">
                              {row.type}
                            </span>
                          </TableCell>

                          <TableCell className="max-w-xs px-4 py-3.5">
                            <Link
                              href={`/admin/enquiries/${row.id}`}
                              className="block"
                            >
                              <div className="truncate font-medium text-foreground">
                                {row.subject || 'No subject'}
                              </div>
                              <div className="truncate text-caption font-normal text-muted-foreground">
                                {row.message}
                              </div>
                            </Link>
                          </TableCell>

                          <TableCell className="px-4 py-3.5 whitespace-nowrap">
                            {row.checkIn && row.checkOut ? (
                              <div>
                                <div className="flex items-center gap-1 text-caption font-medium text-foreground">
                                  <Calendar className="size-3 text-muted-foreground" />
                                  {row.checkIn} to {row.checkOut}
                                </div>
                                <div className="text-caption font-normal text-muted-foreground">
                                  {row.guests ? `${row.guests} guests` : ''}{' '}
                                  {row.roomTypeInterest
                                    ? `• ${row.roomTypeInterest}`
                                    : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-caption text-muted-foreground italic">
                                No dates
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="px-4 py-3.5 whitespace-nowrap">
                            {row.assignedTo ? (
                              <span className="inline-flex items-center gap-1 text-caption text-foreground">
                                <User className="size-3 text-muted-foreground" />
                                {row.assignedTo.name}
                              </span>
                            ) : (
                              <span className="text-caption text-muted-foreground italic">
                                Unassigned
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="px-4 py-3.5 whitespace-nowrap">
                            <EnquiryStatusBadge
                              status={row.status}
                              isOverdue={row.isOverdue}
                            />
                          </TableCell>

                          <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                            <time
                              dateTime={row.createdAt}
                              title={new Date(row.createdAt).toLocaleString(
                                'en-GB',
                              )}
                              className="cursor-help text-caption text-muted-foreground hover:text-foreground"
                            >
                              {formatRelativeTime(row.createdAt)}
                            </time>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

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
                            className="text-small font-bold text-foreground hover:text-brand-ink"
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
                      <div className="line-clamp-1 text-caption font-semibold text-foreground">
                        {row.subject || 'No subject'}
                      </div>
                      <div className="line-clamp-2 text-caption text-muted-foreground">
                        {row.message}
                      </div>
                    </Link>

                    {row.checkIn && row.checkOut && (
                      <div className="flex items-center gap-1.5 rounded-control bg-muted p-2 text-caption text-foreground">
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

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-muted/40 p-4">
                <div className="flex items-center gap-2 text-caption text-muted-foreground">
                  <span>Rows per page:</span>
                  <ChoiceSelect
                    aria-label="Enquiries per page"
                    className="min-h-11 rounded-control border border-line bg-card px-2 py-1 text-small"
                    value={String(pageSize ?? '')}
                    onValueChange={(next) => {
                      updateQuery({ pageSize: Number(next), page: null });
                    }}
                    options={[
                      { value: String(25), label: '25' },
                      { value: String(50), label: '50' },
                      { value: String(100), label: '100' },
                    ]}
                  />
                  <span className="hidden sm:inline">
                    • Showing {(currentPage - 1) * pageSize + 1} to{' '}
                    {Math.min(currentPage * pageSize, total)} of {total}{' '}
                    enquiries
                  </span>
                </div>

                <div className="ml-auto flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage <= 1 || isLoading}
                    onClick={() => setCurrentPage((prev) => prev - 1)}
                    className="min-h-11 px-3 text-small"
                  >
                    Previous
                  </Button>
                  <span className="text-caption font-medium text-muted-foreground">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage >= totalPages || isLoading}
                    onClick={() => setCurrentPage((prev) => prev + 1)}
                    className="min-h-11 px-3 text-small"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>

        <EnquiryBulkBar
          selectedIds={selectedIds}
          totalOnPage={items.length}
          staffMembers={staffMembers}
          onClearSelection={() => setSelectedIds([])}
        />
      </TabsContent>
    </Tabs>
  );
}
