'use client';

import {
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Filter,
  LayoutGrid,
  List,
  Plus,
  ShieldAlert,
} from 'lucide-react';

import { Button, ButtonLink } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { addDays, formatMonthYear } from '@/lib/dates';

interface CalendarHeaderProps {
  from: string;
  days: number;
  today: string;
  roomTypeId?: string;
  roomTypes: { id: string; name: string; slug: string }[];
  view: 'grid' | 'agenda';
  onFromChange: (newFrom: string) => void;
  onDaysChange: (newDays: number) => void;
  onRoomTypeChange: (newRoomTypeId: string | undefined) => void;
  onViewChange: (newView: 'grid' | 'agenda') => void;
  onOpenBlockModal: () => void;
}

export function CalendarHeader({
  from,
  days,
  today,
  roomTypeId,
  roomTypes,
  view,
  onFromChange,
  onDaysChange,
  onRoomTypeChange,
  onViewChange,
  onOpenBlockModal,
}: CalendarHeaderProps) {
  const handlePrev = () => {
    onFromChange(addDays(from, -days));
  };

  const handleNext = () => {
    onFromChange(addDays(from, days));
  };

  const handleToday = () => {
    onFromChange(today);
  };

  return (
    <div className="flex flex-col gap-4 border-b border-line pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-h2 font-semibold tracking-tight text-ink">
            Calendar
          </h1>
          <p className="text-small text-muted-foreground">
            Live occupancy, reservations and room blocks •{' '}
            {formatMonthYear(from)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink
            href="/admin/calendar/blocks"
            variant="secondary"
            size="default"
            icon={<ShieldAlert className="size-4" />}
          >
            Manage Blocks
          </ButtonLink>

          <Button
            type="button"
            variant="secondary"
            size="default"
            onClick={onOpenBlockModal}
            icon={<CalendarX2 className="size-4" />}
          >
            Block dates
          </Button>

          <ButtonLink
            href="/admin/reservations/new"
            variant="primary"
            size="default"
            icon={<Plus className="size-4" />}
          >
            New reservation
          </ButtonLink>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-h-12 items-center gap-1 rounded-control border border-line bg-card p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handlePrev}
              title={`Previous ${days} days`}
              aria-label={`Previous ${days} days`}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant={from === today ? 'primary' : 'ghost'}
              size="default"
              onClick={handleToday}
              className="px-3"
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleNext}
              title={`Next ${days} days`}
              aria-label={`Next ${days} days`}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div className="relative flex items-center">
            <Input
              type="date"
              aria-label="Jump to specific date"
              value={from}
              onChange={(e) => {
                if (e.target.value) onFromChange(e.target.value);
              }}
              className="min-h-11 w-auto px-3 text-small font-medium"
            />
          </div>

          <div className="flex min-h-12 items-center gap-1 rounded-control border border-line bg-card p-1">
            {[14, 30, 60].map((d) => (
              <Button
                key={d}
                type="button"
                variant={days === d ? 'primary' : 'ghost'}
                size="default"
                onClick={() => onDaysChange(d)}
                aria-pressed={days === d}
                aria-label={`${d} days`}
                className="px-3"
              >
                {d} days
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Filter className="size-3.5 text-muted-foreground" />
            <Select
              items={[
                { value: 'all', label: 'All Room Types' },
                ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
              ]}
              value={roomTypeId || 'all'}
              onValueChange={(val) =>
                onRoomTypeChange(val === 'all' || !val ? undefined : val)
              }
            >
              <SelectTrigger
                aria-label="Filter by room type"
                className="min-h-11 w-44"
              >
                <SelectValue placeholder="All Room Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Room Types</SelectItem>
                {roomTypes.map((rt) => (
                  <SelectItem key={rt.id} value={rt.id}>
                    {rt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Tabs
            value={view}
            onValueChange={(val) =>
              onViewChange(val === 'agenda' ? 'agenda' : 'grid')
            }
          >
            <TabsList aria-label="Calendar view" className="min-h-12">
              <TabsTrigger value="grid" className="min-h-11 gap-1.5 px-3">
                <LayoutGrid className="size-4" />
                Grid
              </TabsTrigger>
              <TabsTrigger value="agenda" className="min-h-11 gap-1.5 px-3">
                <List className="size-4" />
                Agenda
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
