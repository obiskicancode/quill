'use client';

import { Archive, ShieldAlert, UserCheck, X } from 'lucide-react';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { StaffOption } from '@/types/enquiries-admin.types';

interface EnquiryBulkBarProps {
  selectedIds: string[];
  totalOnPage: number;
  staffMembers: StaffOption[];
  onClearSelection: () => void;
  onRefresh: () => void;
}

export function EnquiryBulkBar({
  selectedIds,
  totalOnPage,
  staffMembers,
  onClearSelection,
  onRefresh,
}: EnquiryBulkBarProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const confirm = useConfirm();

  async function setConfirmDialog(options: {
    open: boolean;
    title: string;
    description: string;
    action: 'assign' | 'close' | 'spam' | 'not_spam';
    assignedTo?: string;
  }) {
    if (
      await confirm({
        title: options.title,
        description: options.description,
        confirmLabel: 'Apply to selected enquiries',
      })
    ) {
      await executeBulkAction(options.action, options.assignedTo);
    }
  }

  if (selectedIds.length === 0) return null;

  async function executeBulkAction(
    action: 'assign' | 'close' | 'spam' | 'not_spam',
    assignedTo?: string,
  ) {
    setIsProcessing(true);
    try {
      const res = await adminService.bulkEnquiries({
        action,
        ids: selectedIds,
        assignedTo: assignedTo || null,
      });

      const data = res;

      toast.add({
        title: 'Bulk action completed',
        description: `Updated ${data.data.modifiedCount} enquiries.`,
        type: 'success',
      });

      onClearSelection();
      onRefresh();
    } catch (err: unknown) {
      toast.add({
        title: 'Bulk action failed',
        description:
          err instanceof Error
            ? err.message
            : 'An error occurred during bulk update.',
        type: 'error',
      });
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <>
      <div className="fixed bottom-6 left-1/2 z-40 w-[95%] max-w-2xl -translate-x-1/2">
        <div className="flex animate-in flex-wrap items-center justify-between gap-3 rounded-xl border border-white/20 bg-ink p-3 text-paper shadow-2xl duration-200 fade-in slide-in-from-bottom-4">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-paper">
              {selectedIds.length} of {totalOnPage} selected
            </span>
            <span className="hidden text-caption text-white/70 sm:inline">
              (Current page only)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Assign Dropdown */}
            <Select
              onValueChange={(val) => {
                if (!val) return;
                const staffId = String(val);
                setConfirmDialog({
                  open: true,
                  title: `Assign ${selectedIds.length} Enquiries?`,
                  description: `These enquiries will be assigned to ${
                    staffMembers.find((s) => s.id === staffId)?.name || 'staff'
                  }.`,
                  action: 'assign',
                  assignedTo: staffId,
                });
              }}
            >
              <SelectTrigger className="h-8 w-32.5 border-white/20 bg-white/10 text-xs text-white hover:bg-white/20">
                <UserCheck className="mr-1 size-3" />
                <SelectValue placeholder="Assign to..." />
              </SelectTrigger>
              <SelectContent>
                {staffMembers.map((staff) => (
                  <SelectItem key={staff.id} value={staff.id}>
                    {staff.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Mark as Closed */}
            <Button
              variant="ghost"
              size="sm"
              disabled={isProcessing}
              onClick={() => {
                setConfirmDialog({
                  open: true,
                  title: `Close ${selectedIds.length} Enquiries?`,
                  description:
                    'Closed enquiries can be reopened later. Converted bookings will remain protected.',
                  action: 'close',
                });
              }}
              className="h-8 px-2.5 text-xs text-white hover:bg-white/20"
            >
              <Archive className="mr-1 size-3.5" />
              Close
            </Button>

            {/* Mark as Spam */}
            <Button
              variant="ghost"
              size="sm"
              disabled={isProcessing}
              onClick={() => {
                setConfirmDialog({
                  open: true,
                  title: `Mark ${selectedIds.length} Enquiries as Spam?`,
                  description:
                    'Spam enquiries are removed from active counts and tabs, moving to the Spam tab.',
                  action: 'spam',
                });
              }}
              className="h-8 px-2.5 text-xs text-destructive-on-dark hover:bg-destructive/20"
            >
              <ShieldAlert className="mr-1 size-3.5" />
              Spam
            </Button>

            {/* Clear selection */}
            <Button
              variant="ghost"
              size="icon"
              onClick={onClearSelection}
              aria-label="Clear selection"
              className="size-8 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
