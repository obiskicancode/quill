'use client';

import { Edit, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { FaqDialog } from '@/components/admin/content/FaqDialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { ReorderButtons } from '@/components/admin/ReorderButtons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useDeleteFaq,
  useFaqs,
  useReorderFaqs,
} from '@/hooks/services/admin/use-content';
import type { FaqAdminItem } from '@/types/content-admin.types';

export default function FaqsAdminPage() {
  const reorderFaqsMutation = useReorderFaqs();
  const deleteFaqMutation = useDeleteFaq();

  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedFaq, setSelectedFaq] = useState<FaqAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const { data, isPending: isLoading, error, refetch: loadFaqs } = useFaqs();
  const faqs = data?.items ?? [];
  const categories = data?.categories ?? [];

  async function handleMove(index: number, direction: 'up' | 'down') {
    if (reorderFaqsMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= faqs.length) return;

    const reordered = [...faqs];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setReorderAnnouncement(
      `FAQ moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await reorderFaqsMutation.mutateAsync([reordered.map((item) => item.id)]);
    } catch {
      toast.add({
        title: ERROR_MESSAGES.REORDER_ERROR,
        description: ERROR_MESSAGES.FAILED_TO_PERSIST_ORDER,
        type: 'error',
      });
      loadFaqs();
    }
  }

  async function handleDelete(faq: FaqAdminItem) {
    if (deleteFaqMutation.isPending) return;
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
      await deleteFaqMutation.mutateAsync([faq.id]);

      toast.add({
        title: 'Deleted',
        description: 'FAQ removed.',
        type: 'success',
      });
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.DELETE_ERROR,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_DELETING_FAQ,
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
          <h2 className="text-small font-semibold text-ink">
            Frequently Asked Questions ({faqs.length})
          </h2>
          <p className="text-caption text-muted-foreground">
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
          className="min-h-9 gap-1.5 bg-primary px-3.5 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add FAQ
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-4 py-3">Order</TableHead>
                <TableHead className="px-4 py-3">Category</TableHead>
                <TableHead className="px-4 py-3">
                  Question & Answer Preview
                </TableHead>
                <TableHead className="px-4 py-3">Status</TableHead>
                <TableHead className="px-4 py-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line">
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading FAQs...
                  </TableCell>
                </TableRow>
              ) : faqs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No FAQs added yet. Click &quot;Add FAQ&quot; to answer
                    common guest questions.
                  </TableCell>
                </TableRow>
              ) : (
                faqs.map((f, idx) => {
                  return (
                    <TableRow
                      key={f.id}
                      className="transition-colors hover:bg-muted/50"
                    >
                      <TableCell className="w-16 px-4 py-3 text-center">
                        <ReorderButtons
                          label={`question`}
                          index={idx}
                          count={faqs.length}
                          showPosition={true}
                          onMove={(direction) => handleMove(idx, direction)}
                        />
                      </TableCell>

                      <TableCell className="px-4 py-3 font-medium text-muted-foreground">
                        {f.category || 'General'}
                      </TableCell>

                      <TableCell className="max-w-md px-4 py-3">
                        <div className="text-small font-semibold text-ink">
                          {f.question}
                        </div>
                        <div className="mt-1 line-clamp-2 text-caption text-muted-foreground">
                          {f.answer.replace(/#|\*|-/g, '')}
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${
                            f.isActive
                              ? 'bg-success/10 text-success'
                              : 'bg-muted/10 text-muted-foreground'
                          }`}
                        >
                          {f.isActive ? 'Published' : 'Draft'}
                        </span>
                      </TableCell>

                      <TableCell className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedFaq(f);
                              setIsDialogOpen(true);
                            }}
                            className="h-8 gap-1 px-2.5 text-caption font-semibold"
                          >
                            <Edit className="size-3.5" />
                            Edit
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDelete(f)}
                            className="h-8 gap-1 px-2.5 text-caption text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <FaqDialog
        faq={selectedFaq}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedFaq(null);
        }}
        categories={categories}
      />
    </div>
  );
}
