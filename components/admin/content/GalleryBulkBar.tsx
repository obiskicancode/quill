'use client';

import { CheckSquare, Eye, EyeOff, Trash2, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';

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
  const [selectedCategory, setSelectedCategory] = useState('');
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
        className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-line bg-card/95 px-4 py-2.5 text-xs font-medium text-ink shadow-xl backdrop-blur-md"
      >
        <div className="flex items-center gap-1.5 border-r border-line pr-3">
          <CheckSquare className="size-4 text-brand" />
          <span>
            <strong>{selectedCount}</strong> of {totalOnPage} selected
          </span>
          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            (current page only)
          </span>
        </div>

        {/* Change category */}
        <div className="flex items-center gap-1">
          <select
            value={selectedCategory}
            onChange={(e) => {
              const cat = e.target.value;
              setSelectedCategory('');
              if (cat) handleAction('categorize', { category: cat });
            }}
            disabled={isProcessing}
            className="h-8 rounded border border-line bg-muted px-2 text-xs"
          >
            <option value="">Set category...</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {/* Publish */}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isProcessing}
          onClick={() => handleAction('publish')}
          className="h-8 gap-1 px-2.5 text-xs"
        >
          <Eye className="size-3.5" />
          Publish
        </Button>

        {/* Unpublish */}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isProcessing}
          onClick={() => handleAction('unpublish')}
          className="h-8 gap-1 px-2.5 text-xs"
        >
          <EyeOff className="size-3.5" />
          Unpublish
        </Button>

        {/* Delete */}
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={isProcessing}
          onClick={() => void handleAction('delete')}
          className="h-8 gap-1 px-2.5 text-xs"
        >
          <Trash2 className="size-3.5" />
          Delete
        </Button>

        {/* Close / Deselect */}
        <button
          type="button"
          onClick={onClear}
          className="ml-1 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          title="Clear selection"
        >
          <X className="size-4" />
        </button>
      </div>
    </>
  );
}
