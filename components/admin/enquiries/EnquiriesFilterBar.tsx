'use client';

import { AlertCircle, Filter, Search, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  EnquiryFilterState,
  StaffOption,
} from '@/types/enquiries-admin.types';

interface EnquiriesFilterBarProps {
  filters: EnquiryFilterState;
  staffMembers: StaffOption[];
  onFilterChange: (next: EnquiryFilterState) => void;
  onClearFilters: () => void;
  totalResults: number;
}

export const ENQUIRY_TYPE_OPTIONS = [
  { value: 'booking_enquiry', label: 'Booking Enquiry' },
  { value: 'general', label: 'General Enquiry' },
  { value: 'group_booking', label: 'Group Booking' },
  { value: 'event_conference', label: 'Event or Conference' },
  { value: 'corporate', label: 'Corporate Account' },
  { value: 'complaint_feedback', label: 'Feedback / Complaint' },
];

export function EnquiriesFilterBar({
  filters,
  staffMembers,
  onFilterChange,
  onClearFilters,
  totalResults,
}: EnquiriesFilterBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
  }> = [];

  if (filters.q) {
    activeChips.push({
      key: 'q',
      label: `Search: "${filters.q}"`,
      onRemove: () => onFilterChange({ ...filters, q: '' }),
    });
  }

  if (filters.type.length > 0) {
    const labels = filters.type
      .map((t) => ENQUIRY_TYPE_OPTIONS.find((o) => o.value === t)?.label || t)
      .join(', ');
    activeChips.push({
      key: 'type',
      label: `Type: ${labels}`,
      onRemove: () => onFilterChange({ ...filters, type: [] }),
    });
  }

  if (filters.assignedTo) {
    let assigneeLabel = 'Assigned';
    if (filters.assignedTo === 'me') assigneeLabel = 'Assigned to me';
    else if (filters.assignedTo === 'unassigned') assigneeLabel = 'Unassigned';
    else {
      const match = staffMembers.find((s) => s.id === filters.assignedTo);
      assigneeLabel = match ? `Assigned: ${match.name}` : 'Assigned staff';
    }
    activeChips.push({
      key: 'assignedTo',
      label: assigneeLabel,
      onRemove: () => onFilterChange({ ...filters, assignedTo: '' }),
    });
  }

  if (filters.from || filters.to) {
    activeChips.push({
      key: 'receivedDate',
      label: `Received: ${filters.from || '…'} to ${filters.to || '…'}`,
      onRemove: () => onFilterChange({ ...filters, from: '', to: '' }),
    });
  }

  if (filters.checkInFrom || filters.checkInTo) {
    activeChips.push({
      key: 'checkInDate',
      label: `Stay: ${filters.checkInFrom || '…'} to ${filters.checkInTo || '…'}`,
      onRemove: () =>
        onFilterChange({ ...filters, checkInFrom: '', checkInTo: '' }),
    });
  }

  if (filters.overdue) {
    activeChips.push({
      key: 'overdue',
      label: 'Unanswered > 24h',
      onRemove: () => onFilterChange({ ...filters, overdue: false }),
    });
  }

  return (
    <div className="space-y-3">
      {/* Desktop Bar */}
      <Card className="hidden border-line bg-card p-3.5 shadow-sm md:block">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search by name, email, phone, message..."
              value={filters.q}
              onChange={(e) =>
                onFilterChange({ ...filters, q: e.target.value })
              }
              className="h-9 pr-8 pl-9 text-xs"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, q: '' })}
                className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Type Filter */}
          <div className="w-[170px]">
            <Select
              value={filters.type[0] || 'all'}
              onValueChange={(val) =>
                onFilterChange({
                  ...filters,
                  type: !val || val === 'all' ? [] : [val],
                })
              }
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {ENQUIRY_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Assignee Filter */}
          <div className="w-[170px]">
            <Select
              value={filters.assignedTo || 'all'}
              onValueChange={(val) =>
                onFilterChange({
                  ...filters,
                  assignedTo: !val || val === 'all' ? '' : val,
                })
              }
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="All assignees" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All assignees</SelectItem>
                <SelectItem value="me">Assigned to me</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {staffMembers.map((staff) => (
                  <SelectItem key={staff.id} value={staff.id}>
                    {staff.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Overdue Checkbox */}
          <div className="flex items-center gap-2 rounded border border-line bg-muted px-2 py-1">
            <Checkbox
              id="overdue-toggle"
              checked={filters.overdue}
              onCheckedChange={(checked) =>
                onFilterChange({ ...filters, overdue: Boolean(checked) })
              }
            />
            <Label
              htmlFor="overdue-toggle"
              className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-destructive"
            >
              <AlertCircle className="size-3" />
              Overdue (&gt;24h)
            </Label>
          </div>

          {/* Clear Filters Button */}
          {activeChips.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Reset
            </Button>
          )}
        </div>
      </Card>

      {/* Mobile Bar Trigger */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search enquiries..."
            value={filters.q}
            onChange={(e) => onFilterChange({ ...filters, q: e.target.value })}
            className="h-10 pr-8 pl-9 text-xs"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, q: '' })}
              className="absolute top-3 right-3 text-muted-foreground"
              aria-label="Clear search"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button
          variant="secondary"
          onClick={() => setMobileOpen(true)}
          className="h-10 gap-1.5 px-3 text-xs"
        >
          <Filter className="size-3.5" />
          Filters {activeChips.length > 0 && `(${activeChips.length})`}
        </Button>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-1 text-[11px] font-medium text-muted-foreground">
            Active filters:
          </span>
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                className="inline-flex size-3.5 items-center justify-center rounded-full transition-colors hover:bg-primary hover:text-primary-foreground"
                aria-label={`Remove filter ${chip.label}`}
              >
                <X className="size-2.5" />
              </button>
            </span>
          ))}

          <button
            type="button"
            onClick={onClearFilters}
            className="ml-2 text-xs font-semibold text-brand hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Screen Reader Live Announcement */}
      <div className="sr-only" aria-live="polite">
        Showing {totalResults} enquiry results.
      </div>

      {/* Mobile Filter Sheet Modal */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-xs md:hidden">
          <div className="max-h-[85vh] space-y-4 overflow-y-auto rounded-t-2xl border-t border-line bg-card p-5">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <h3 className="font-display text-base font-bold">
                Filter Enquiries
              </h3>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1 text-muted-foreground hover:text-foreground"
                aria-label="Close filters"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <Label className="mb-1 block text-xs font-semibold">
                  Enquiry Type
                </Label>
                <Select
                  value={filters.type[0] || 'all'}
                  onValueChange={(val) =>
                    onFilterChange({
                      ...filters,
                      type: !val || val === 'all' ? [] : [val],
                    })
                  }
                >
                  <SelectTrigger className="h-10 text-xs">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    {ENQUIRY_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="mb-1 block text-xs font-semibold">
                  Assigned To
                </Label>
                <Select
                  value={filters.assignedTo || 'all'}
                  onValueChange={(val) =>
                    onFilterChange({
                      ...filters,
                      assignedTo: !val || val === 'all' ? '' : val,
                    })
                  }
                >
                  <SelectTrigger className="h-10 text-xs">
                    <SelectValue placeholder="All assignees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All assignees</SelectItem>
                    <SelectItem value="me">Assigned to me</SelectItem>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {staffMembers.map((staff) => (
                      <SelectItem key={staff.id} value={staff.id}>
                        {staff.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="mb-1 block text-xs font-semibold">
                  Date Received (Range)
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="date"
                    value={filters.from}
                    onChange={(e) =>
                      onFilterChange({ ...filters, from: e.target.value })
                    }
                    className="h-10 text-xs"
                  />
                  <Input
                    type="date"
                    value={filters.to}
                    onChange={(e) =>
                      onFilterChange({ ...filters, to: e.target.value })
                    }
                    className="h-10 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Checkbox
                  id="mobile-overdue"
                  checked={filters.overdue}
                  onCheckedChange={(checked) =>
                    onFilterChange({ ...filters, overdue: Boolean(checked) })
                  }
                />
                <Label
                  htmlFor="mobile-overdue"
                  className="cursor-pointer text-xs font-semibold"
                >
                  Unanswered for more than 24 hours (Overdue)
                </Label>
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-line pt-4">
              <Button
                variant="secondary"
                onClick={() => {
                  onClearFilters();
                  setMobileOpen(false);
                }}
                className="flex-1"
              >
                Clear all
              </Button>
              <Button onClick={() => setMobileOpen(false)} className="flex-1">
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
