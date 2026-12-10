'use client';

import NextImage from 'next/image';
import { Edit, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { TestimonialDialog } from '@/components/admin/content/TestimonialDialog';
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
  useDeleteTestimonial,
  useReorderTestimonials,
  useTestimonials,
} from '@/hooks/services/admin/use-content';
import { useRoomTypes } from '@/hooks/services/admin/use-inventory';
import type { TestimonialAdminItem } from '@/types/content-admin.types';

export default function TestimonialsAdminPage() {
  const reorderTestimonialsMutation = useReorderTestimonials();
  const deleteTestimonialMutation = useDeleteTestimonial();

  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedTestimonial, setSelectedTestimonial] =
    useState<TestimonialAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadData,
  } = useTestimonials();
  const testimonials = data ?? [];
  const { data: roomTypes = [] } = useRoomTypes();

  async function handleMove(index: number, direction: 'up' | 'down') {
    if (reorderTestimonialsMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= testimonials.length) return;

    const reordered = [...testimonials];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setReorderAnnouncement(
      `Review from ${moved.guestName} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await reorderTestimonialsMutation.mutateAsync([
        reordered.map((item) => item.id),
      ]);
    } catch {
      toast.add({
        title: ERROR_MESSAGES.REORDER_ERROR,
        description: ERROR_MESSAGES.FAILED_TO_PERSIST_ORDER,
        type: 'error',
      });
      loadData();
    }
  }

  async function handleDelete(t: TestimonialAdminItem) {
    if (deleteTestimonialMutation.isPending) return;
    if (
      !(await confirm({
        title: 'Delete testimonial?',
        description: `Are you sure you want to delete the testimonial from ${t.guestName}?`,
        confirmLabel: 'Delete testimonial',
        tone: 'danger',
      }))
    )
      return;
    try {
      await deleteTestimonialMutation.mutateAsync([t.id]);

      toast.add({
        title: 'Deleted',
        description: 'Testimonial removed.',
        type: 'success',
      });
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.DELETE_ERROR,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_DELETING_TESTIMONIAL,
        type: 'error',
      });
    }
  }

  const featuredCount = testimonials.filter(
    (t) => t.isFeatured && t.isActive,
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guest Testimonials"
        description="Curate verified guest reviews, ratings, room associations, and the home page featured carousel."
      />

      <ContentNav />
      {error && (
        <div role="alert" className="text-destructive">
          {error.message}{' '}
          <Button variant="secondary" onClick={() => void loadData()}>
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
            Guest Testimonials ({testimonials.length})
          </h2>
          <p className="text-caption text-muted-foreground">
            {featuredCount} of 6 featured on the home page. Reorder using Move
            Up and Down.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setSelectedTestimonial(null);
            setIsDialogOpen(true);
          }}
          className="min-h-9 gap-1.5 bg-primary px-3.5 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Testimonial
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-4 py-3">Order</TableHead>
                <TableHead className="px-4 py-3">Guest & Review</TableHead>
                <TableHead className="px-4 py-3">Rating</TableHead>
                <TableHead className="px-4 py-3">Room Tag</TableHead>
                <TableHead className="px-4 py-3">Placement</TableHead>
                <TableHead className="px-4 py-3">Status</TableHead>
                <TableHead className="px-4 py-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line">
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading testimonials...
                  </TableCell>
                </TableRow>
              ) : testimonials.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No testimonials added yet. Click &quot;Add Testimonial&quot;
                    to add verified guest reviews.
                  </TableCell>
                </TableRow>
              ) : (
                testimonials.map((t, idx) => (
                  <TableRow
                    key={t.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    <TableCell className="w-16 px-4 py-3 text-center">
                      <ReorderButtons
                        label={`${t.guestName} review`}
                        index={idx}
                        count={testimonials.length}
                        showPosition={true}
                        onMove={(direction) => handleMove(idx, direction)}
                      />
                    </TableCell>

                    <TableCell className="max-w-sm px-4 py-3">
                      <div className="flex items-start gap-3">
                        {t.imageUrl ? (
                          <NextImage
                            unoptimized
                            width={640}
                            height={480}
                            src={t.imageUrl}
                            alt={t.imageAlt || t.guestName}
                            className="size-9 shrink-0 rounded-full border border-line object-cover"
                          />
                        ) : (
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-caption font-bold text-brand-ink">
                            {t.guestName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-ink">
                            {t.guestName}
                          </div>
                          {t.location && (
                            <div className="text-caption text-muted-foreground">
                              {t.location}
                            </div>
                          )}
                          <p className="mt-1 line-clamp-2 text-caption text-muted-foreground italic">
                            &quot;{t.quote}&quot;
                          </p>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      {t.rating ? (
                        <div className="flex items-center gap-0.5 text-warning">
                          {Array.from({ length: t.rating }).map((_, i) => (
                            <Star
                              key={i}
                              className="size-3.5 fill-primary text-warning"
                            />
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground/60">—</span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3 text-muted-foreground">
                      {t.roomTypeName || 'Property Wide'}
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      {t.isFeatured ? (
                        <span className="inline-flex items-center gap-1 rounded-control bg-primary/10 px-2 py-0.5 text-caption font-semibold text-brand-ink">
                          ★ Home Featured
                        </span>
                      ) : (
                        <span className="text-caption text-muted-foreground">
                          Room / About
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${
                          t.isActive
                            ? 'bg-success/10 text-success'
                            : 'bg-muted/10 text-muted-foreground'
                        }`}
                      >
                        {t.isActive ? 'Published' : 'Draft'}
                      </span>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedTestimonial(t);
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
                          onClick={() => void handleDelete(t)}
                          className="h-8 gap-1 px-2.5 text-caption text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <TestimonialDialog
        testimonial={selectedTestimonial}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedTestimonial(null);
        }}
        roomTypes={roomTypes}
      />
    </div>
  );
}
