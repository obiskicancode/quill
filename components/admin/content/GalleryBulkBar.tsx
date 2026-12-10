'use client';

import { CheckSquare, Eye, EyeOff, Trash2, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface GalleryBulkBarProps {
  selectedCount: number;
  totalOnPage: number;
  onClear: () => void;
  onBulkAction: (
    action: string,
    extra?: Record<string, unknown>,
  ) => Promise<void>;
  categories: string[];
}

export function GalleryBulkBar({
  selectedCount,
  totalOnPage,
  onClear,
  onBulkAction,
  categories,
}: GalleryBulkBarProps) {
  const confirm = useConfirm();
  const [isProcessing, setIsProcessing] = useState(false);

  if (selectedCount === 0) return null;

  async function handleAction(action: string, extra?: Record<string, unknown>) {
    if (
      action === 'delete' &&
      !(await confirm({
        title: `Delete ${selectedCount} photos?`,
        description:
          'Permanently remove the selected photos? Images used by pages or rooms will be preserved.',
        confirmLabel: 'Delete photos',
        tone: 'danger',
      }))
    )
      return;
    setIsProcessing(true);
    try {
      await onBulkAction(action, extra);
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <>
      <div
        role="region"
        aria-live="polite"
        aria-label="Bulk actions bar"
        className="fixed bottom-6 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-line bg-card/95 px-4 py-2.5 text-caption font-medium text-ink shadow-float backdrop-blur-md"
      >
        <div className="flex items-center gap-1.5 border-r border-line pr-3">
          <CheckSquare className="size-4 text-brand-ink" />
          <span>
            <strong>{selectedCount}</strong> of {totalOnPage} selected
          </span>
          <span className="hidden text-caption text-muted-foreground sm:inline">
            (current page only)
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Select
            value={null}
            items={categories.map((c) => ({
              value: c,
              label: c.charAt(0).toUpperCase() + c.slice(1),
            }))}
            onValueChange={(category) => {
              if (category) void handleAction('categorize', { category });
            }}
            disabled={isProcessing}
          >
            <SelectTrigger
              aria-label="Set category for selected photos"
              className="min-h-11 w-40 text-small"
            >
              <SelectValue placeholder="Set category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isProcessing}
          onClick={() => handleAction('publish')}
          className="min-h-11 gap-1 px-3 text-small"
        >
          <Eye className="size-3.5" />
          Publish
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isProcessing}
          onClick={() => handleAction('unpublish')}
          className="min-h-11 gap-1 px-3 text-small"
        >
          <EyeOff className="size-3.5" />
          Unpublish
        </Button>

        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={isProcessing}
          onClick={() => void handleAction('delete')}
          className="min-h-11 gap-1 px-3 text-small"
        >
          <Trash2 className="size-3.5" />
          Delete
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClear}
          aria-label="Clear selection"
          className="ml-auto text-muted-foreground"
        >
          <X className="size-4" aria-hidden />
        </Button>
      </div>
    </>
  );
}
