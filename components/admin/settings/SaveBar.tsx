'use client';

import { AlertTriangle, RefreshCw, Save } from 'lucide-react';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';

interface SaveBarProps {
  isDirty: boolean;
  isSaving: boolean;
  scopeNote: string;
  staleError?: string | null;
  onSave: () => void;
  onReviewStale?: () => void;
  readOnly?: boolean;
  readOnlyMessage?: string;
}

export function SaveBar({
  isDirty,
  isSaving,
  scopeNote,
  staleError,
  onSave,
  onReviewStale,
  readOnly = false,
  readOnlyMessage = 'You have read-only access to this section.',
}: SaveBarProps) {
  // Unsaved changes browser prompt on page unload
  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  return (
    <div className="sticky bottom-0 z-30 -mx-4 mt-8 -mb-4 bg-paper/95 px-4 py-3.5 backdrop-blur-md sm:-mx-6 sm:px-6">
      <div className="flex flex-col gap-3 rounded-card border border-line bg-card p-4 shadow-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          {staleError ? (
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              <span className="text-small font-semibold">{staleError}</span>
            </div>
          ) : readOnly ? (
            <p className="text-small font-medium text-muted-foreground">
              {readOnlyMessage}
            </p>
          ) : (
            <div className="flex items-center gap-2">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  isDirty ? 'animate-pulse bg-warning' : 'bg-success'
                }`}
                aria-hidden
              />
              <span className="text-small font-semibold">
                {isDirty ? 'Unsaved changes' : 'All changes saved'}
              </span>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{scopeNote}</p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {staleError && onReviewStale && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onReviewStale}
              className="min-h-11"
            >
              <RefreshCw className="mr-1.5 size-4" aria-hidden />
              Review changes
            </Button>
          )}

          {!readOnly && (
            <Button
              type="button"
              disabled={!isDirty || isSaving}
              loading={isSaving}
              onClick={onSave}
              className="min-h-11 min-w-28 px-5 font-semibold"
            >
              <Save className="size-4" aria-hidden />
              Save changes
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
