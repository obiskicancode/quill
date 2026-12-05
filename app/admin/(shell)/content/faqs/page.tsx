'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Edit, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { FaqDialog } from '@/components/admin/content/FaqDialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { toast } from '@/components/ui/toast';
import { useFaqs } from '@/hooks/services/admin/use-content';
import { queryKeys } from '@/hooks/services/query-keys';
import type { FaqAdminItem } from '@/types/content-admin.types';

export default function FaqsAdminPage() {
  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedFaq, setSelectedFaq] = useState<FaqAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const queryClient = useQueryClient();
  const { data, isPending: isLoading, error, refetch: loadFaqs } = useFaqs();
  const faqs = data?.items ?? [];
  const categories = data?.categories ?? [];

  async function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= faqs.length) return;

    const reordered = [...faqs];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    queryClient.setQueryData(queryKeys.admin.content.faqs(), {
      ...data,
      items: reordered,
      categories,
    });
    setReorderAnnouncement(
      `FAQ moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await adminService.reorderFaqs(reordered.map((item) => item.id));
    } catch {
      toast.add({
        title: 'Reorder error',
        description: 'Failed to persist order.',
        type: 'error',
      });
      loadFaqs();
    }
  }

  async function handleDelete(faq: FaqAdminItem) {
    if (
      !(await confirm({
        title: 'Delete FAQ?',
        description: `Are you sure you want to delete this FAQ: "${faq.question}"?`,
        confirmLabel: 'Delete FAQ',
        tone: 'danger',
      }))
    )
      return;
    try {
      await adminService.deleteFaq(faq.id);

      toast.add({
        title: 'Deleted',
        description: 'FAQ removed.',
        type: 'success',
      });
      loadFaqs();
    } catch (err) {
      toast.add({
        title: 'Delete error',
        description: err instanceof Error ? err.message : 'Error deleting FAQ.',
        type: 'error',
      });
    }
  }

  const publishedCount = faqs.filter((f) => f.isActive).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Frequently Asked Questions"
        description="Help guests find immediate answers to arrival, payment, amenities, and policy questions on the Contact page."
      />

      <ContentNav />
      {error && (
        <div role="alert" className="text-destructive">
          {error.message}{' '}
          <Button variant="secondary" onClick={() => void loadFaqs()}>
            Retry
          </Button>
        </div>
      )}

      <div className="sr-only" aria-live="polite">
        {reorderAnnouncement}
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Frequently Asked Questions ({faqs.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            {publishedCount} published on the public Contact page. Reorder using
            Move Up and Down.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setSelectedFaq(null);
            setIsDialogOpen(true);
          }}
          className="min-h-9 gap-1.5 bg-brand px-3.5 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add FAQ
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Question & Answer Preview</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading FAQs...
                  </td>
                </tr>
              ) : faqs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No FAQs added yet. Click &quot;Add FAQ&quot; to answer
                    common guest questions.
                  </td>
                </tr>
              ) : (
                faqs.map((f, idx) => {
                  return (
                    <tr
                      key={f.id}
                      className="transition-colors hover:bg-muted/50"
                    >
                      {/* Order */}
                      <td className="w-16 px-4 py-3 text-center">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 'up')}
                            disabled={idx === 0}
                            aria-label={`Move question up`}
                            className="rounded p-1 text-muted-foreground hover:bg-card hover:text-ink disabled:opacity-30"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <span className="w-4 font-semibold text-ink">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 'down')}
                            disabled={idx === faqs.length - 1}
                            aria-label={`Move question down`}
                            className="rounded p-1 text-muted-foreground hover:bg-card hover:text-ink disabled:opacity-30"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="px-4 py-3 font-medium text-muted-foreground">
                        {f.category || 'General'}
                      </td>

                      {/* Question & Answer */}
                      <td className="max-w-md px-4 py-3">
                        <div className="text-sm font-semibold text-ink">
                          {f.question}
                        </div>
                        <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {f.answer.replace(/#|\*|-/g, '')}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            f.isActive
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                          }`}
                        >
                          {f.isActive ? 'Published' : 'Draft'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedFaq(f);
                              setIsDialogOpen(true);
                            }}
                            className="h-8 gap-1 px-2.5 text-xs font-semibold"
                          >
                            <Edit className="size-3.5" />
                            Edit
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDelete(f)}
                            className="h-8 gap-1 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <FaqDialog
        faq={selectedFaq}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedFaq(null);
        }}
        onSave={loadFaqs}
        categories={categories}
      />
    </div>
  );
}
