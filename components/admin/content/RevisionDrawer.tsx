/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { formatDistanceToNow } from 'date-fns';
import { History, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { usePageRevisions } from '@/hooks/services/admin/use-content';
import { cn } from '@/lib/utils';
import type { SitePageRevisionItem } from '@/types/content-admin.types';

interface RevisionDrawerProps {
  pageSlug: string;
  currentBody: string;
  isOpen: boolean;
  onClose: () => void;
  onRestore: (revisionId: string) => Promise<void>;
}

export function RevisionDrawer({
  pageSlug,
  currentBody,
  isOpen,
  onClose,
  onRestore,
}: RevisionDrawerProps) {
  const revisionsQuery = usePageRevisions(pageSlug, isOpen);
  const revisions = revisionsQuery.data?.data ?? [];
  const [selectedRevision, setSelectedRevision] =
    useState<SitePageRevisionItem | null>(null);
  const isLoading = revisionsQuery.isPending;
  const confirm = useConfirm();
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setSelectedRevision(null);
      return;
    }
    if (!selectedRevision && revisionsQuery.data?.data[0])
      setSelectedRevision(revisionsQuery.data.data[0]);
  }, [isOpen, selectedRevision, revisionsQuery.data]);

  if (!isOpen) return null;

  async function handleConfirmRestore() {
    if (!selectedRevision) return;
    if (
      !(await confirm({
        title: 'Restore revision?',
        description:
          'Restore this revision’s content and discard unsaved edits? The page keeps its current publish status.',
        confirmLabel: 'Restore revision',
      }))
    )
      return;
    setIsRestoring(true);
    try {
      await onRestore(selectedRevision.id);
      onClose();
    } catch (error) {
      toast.add({
        title: 'Could not restore the revision',
        description: error instanceof Error ? error.message : undefined,
        type: 'error',
      });
    } finally {
      setIsRestoring(false);
    }
  }

  function computeLineDiff(oldText: string, newText: string) {
    const oldLines = oldText.split('\n');
    const newLines = newText.split('\n');

    const max = Math.max(oldLines.length, newLines.length);
    const diff = [];

    for (let i = 0; i < max; i++) {
      const o = oldLines[i];
      const n = newLines[i];

      if (o === n) {
        diff.push({ type: 'same', text: o ?? '' });
      } else {
        if (o !== undefined) diff.push({ type: 'removed', text: o });
        if (n !== undefined) diff.push({ type: 'added', text: n });
      }
    }

    return diff;
  }

  const diffItems = selectedRevision
    ? computeLineDiff(selectedRevision.body || '', currentBody)
    : [];

  return (
    <>
      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !isRestoring) onClose();
        }}
      >
        <SheetContent
          size="2xl"
          showCloseButton={false}
          className="overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="rounded-md bg-primary/10 p-2 text-brand-ink">
                <History className="size-4" />
              </div>
              <div>
                <SheetTitle className="text-body font-semibold text-ink">
                  Revision History
                </SheetTitle>
                <p className="text-caption text-muted-foreground">
                  Review past saves, compare line differences, or restore
                  previous versions (up to 50 kept).
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
              aria-label="Close revision drawer"
            >
              <X className="size-5" />
            </Button>
          </div>

          <div className="grid flex-1 overflow-hidden md:grid-cols-5">
            <div className="space-y-1.5 overflow-y-auto border-r border-line bg-muted/50 p-3 md:col-span-2">
              {revisionsQuery.isError ? (
                <p role="alert">
                  Could not load revisions.{' '}
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => void revisionsQuery.refetch()}
                  >
                    Try again
                  </Button>
                </p>
              ) : isLoading ? (
                <p className="py-8 text-center text-caption text-muted-foreground">
                  Loading revisions...
                </p>
              ) : revisions.length === 0 ? (
                <p className="py-8 text-center text-caption text-muted-foreground">
                  No saved revisions yet.
                </p>
              ) : (
                revisions.map((rev, idx) => {
                  const isSelected = selectedRevision?.id === rev.id;
                  const formattedTime = formatDistanceToNow(
                    new Date(rev.createdAt),
                    {
                      addSuffix: true,
                    },
                  );

                  return (
                    <Button
                      variant="ghost"
                      size="sm"
                      key={rev.id}
                      type="button"
                      onClick={() => setSelectedRevision(rev)}
                      className={cn(
                        'h-auto whitespace-normal',
                        `w-full rounded-lg p-2.5 text-left text-caption transition-all ${
                          isSelected
                            ? 'border border-primary/40 bg-card shadow-xs'
                            : 'border border-transparent text-muted-foreground hover:bg-card/60'
                        }`,
                      )}
                    >
                      <div className="flex items-center justify-between font-semibold text-ink">
                        <span>Version #{revisions.length - idx}</span>
                        <span className="text-caption text-muted-foreground">
                          {formattedTime}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-caption text-muted-foreground">
                        <span>{rev.editorName || 'Automated / System'}</span>
                        {rev.note && <span>• {rev.note}</span>}
                      </div>
                    </Button>
                  );
                })
              )}
            </div>

            <div className="flex flex-col overflow-hidden bg-card md:col-span-3">
              {selectedRevision ? (
                <>
                  <div className="flex items-center justify-between border-b border-line bg-muted/30 px-4 py-3">
                    <div className="text-caption">
                      <span className="text-muted-foreground">
                        Viewing version saved on{' '}
                      </span>
                      <strong className="text-ink">
                        {new Date(selectedRevision.createdAt).toLocaleString(
                          'en-GB',
                        )}
                      </strong>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleConfirmRestore()}
                      disabled={isRestoring}
                      className="min-h-8 gap-1.5 bg-primary text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
                    >
                      <RotateCcw className="size-3.5" />
                      Restore this version
                    </Button>
                  </div>

                  <div className="flex-1 space-y-1 overflow-y-auto p-4 font-mono text-caption">
                    <div className="mb-3 font-sans text-caption text-muted-foreground">
                      <span className="mr-3 font-semibold text-destructive">
                        - Red: Content in this revision
                      </span>
                      <span className="font-semibold text-success">
                        + Green: Current unsaved changes
                      </span>
                    </div>

                    {diffItems.length === 0 ? (
                      <p className="py-10 text-center font-sans text-muted-foreground">
                        This revision is identical to the current editor text.
                      </p>
                    ) : (
                      diffItems.map((item, i) => {
                        if (item.type === 'removed') {
                          return (
                            <div
                              key={i}
                              className="rounded-control bg-destructive/10 px-2 py-0.5 whitespace-pre-wrap text-destructive"
                            >
                              - {item.text}
                            </div>
                          );
                        }
                        if (item.type === 'added') {
                          return (
                            <div
                              key={i}
                              className="rounded-control bg-success/10 px-2 py-0.5 whitespace-pre-wrap text-success"
                            >
                              + {item.text}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={i}
                            className="px-2 py-0.5 whitespace-pre-wrap text-muted-foreground"
                          >
                            {'  '}
                            {item.text}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center text-caption text-muted-foreground">
                  Select a revision to compare differences.
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
