/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { formatDistanceToNow } from 'date-fns';
import { History, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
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
  const [revisions, setRevisions] = useState<SitePageRevisionItem[]>([]);
  const [selectedRevision, setSelectedRevision] =
    useState<SitePageRevisionItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const confirm = useConfirm();
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setSelectedRevision(null);
      return;
    }

    async function loadRevisions() {
      setIsLoading(true);
      try {
        const res = await adminService.listPageRevisions(pageSlug);
        const data = res;
        if (data.data) {
          setRevisions(data.data);
          if (data.data.length > 0) {
            setSelectedRevision(data.data[0]);
          }
        }
      } catch {
        toast.add({
          title: 'Error',
          description: 'Failed to load revision history.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }

    loadRevisions();
  }, [isOpen, pageSlug]);

  if (!isOpen) return null;

  async function handleConfirmRestore() {
    if (!selectedRevision) return;
    if (
      !(await confirm({
        title: 'Restore revision?',
        description:
          'Replace the saved page and current editor content with this revision?',
        confirmLabel: 'Restore revision',
      }))
    )
      return;
    setIsRestoring(true);
    try {
      await onRestore(selectedRevision.id);
      onClose();
    } finally {
      setIsRestoring(false);
    }
  }

  // Simple line diff computation between selected revision body and currentBody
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
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="rounded-md bg-brand/10 p-2 text-brand">
                <History className="size-4" />
              </div>
              <div>
                <SheetTitle className="text-base font-semibold text-ink">
                  Revision History
                </SheetTitle>
                <p className="text-xs text-muted-foreground">
                  Review past saves, compare line differences, or restore
                  previous versions (up to 50 kept).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
              aria-label="Close revision drawer"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Drawer Content */}
          <div className="grid flex-1 overflow-hidden md:grid-cols-5">
            {/* Revisions List Sidebar */}
            <div className="space-y-1.5 overflow-y-auto border-r border-line bg-muted/50 p-3 md:col-span-2">
              {isLoading ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Loading revisions...
                </p>
              ) : revisions.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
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
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => setSelectedRevision(rev)}
                      className={`w-full rounded-lg p-2.5 text-left text-xs transition-all ${
                        isSelected
                          ? 'border border-brand/40 bg-card shadow-xs'
                          : 'border border-transparent text-muted-foreground hover:bg-card/60'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-ink">
                        <span>Version #{revisions.length - idx}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {formattedTime}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>{rev.editorName || 'Automated / System'}</span>
                        {rev.note && <span>• {rev.note}</span>}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Revision Diff & Details Pane */}
            <div className="flex flex-col overflow-hidden bg-card md:col-span-3">
              {selectedRevision ? (
                <>
                  <div className="flex items-center justify-between border-b border-line bg-muted/30 px-4 py-3">
                    <div className="text-xs">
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
                      className="min-h-8 gap-1.5 bg-brand text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
                    >
                      <RotateCcw className="size-3.5" />
                      Restore this version
                    </Button>
                  </div>

                  {/* Diff Viewer */}
                  <div className="flex-1 space-y-1 overflow-y-auto p-4 font-mono text-xs">
                    <div className="mb-3 font-sans text-[11px] text-muted-foreground">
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
                              className="rounded bg-destructive/10 px-2 py-0.5 whitespace-pre-wrap text-destructive"
                            >
                              - {item.text}
                            </div>
                          );
                        }
                        if (item.type === 'added') {
                          return (
                            <div
                              key={i}
                              className="rounded bg-success/10 px-2 py-0.5 whitespace-pre-wrap text-success"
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
                <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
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
