'use client';

import NextImage from 'next/image';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Edit, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { TestimonialDialog } from '@/components/admin/content/TestimonialDialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { toast } from '@/components/ui/toast';
import { useTestimonials } from '@/hooks/services/admin/use-content';
import { useRoomTypes } from '@/hooks/services/admin/use-inventory';
import { queryKeys } from '@/hooks/services/query-keys';
import type { TestimonialAdminItem } from '@/types/content-admin.types';

export default function TestimonialsAdminPage() {
  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedTestimonial, setSelectedTestimonial] =
    useState<TestimonialAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const queryClient = useQueryClient();
  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadData,
  } = useTestimonials();
  const testimonials = data ?? [];
  const { data: roomTypes = [] } = useRoomTypes();

  async function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= testimonials.length) return;

    const reordered = [...testimonials];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    queryClient.setQueryData(queryKeys.admin.content.testimonials(), reordered);
    setReorderAnnouncement(
      `Review from ${moved.guestName} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await adminService.reorderTestimonials(reordered.map((item) => item.id));
    } catch {
      toast.add({
        title: 'Reorder error',
        description: 'Failed to persist order.',
        type: 'error',
      });
      loadData();
    }
  }

  async function handleDelete(t: TestimonialAdminItem) {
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
      await adminService.deleteTestimonial(t.id);

      toast.add({
        title: 'Deleted',
        description: 'Testimonial removed.',
        type: 'success',
      });
      loadData();
    } catch (err) {
      toast.add({
        title: 'Delete error',
        description:
          err instanceof Error ? err.message : 'Error deleting testimonial.',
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
          <h2 className="text-sm font-semibold text-ink">
            Guest Testimonials ({testimonials.length})
          </h2>
          <p className="text-xs text-muted-foreground">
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
          className="min-h-9 gap-1.5 bg-brand px-3.5 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Testimonial
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Guest & Review</th>
                <th className="px-4 py-3">Rating</th>
                <th className="px-4 py-3">Room Tag</th>
                <th className="px-4 py-3">Placement</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading testimonials...
                  </td>
                </tr>
              ) : testimonials.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No testimonials added yet. Click &quot;Add Testimonial&quot;
                    to add verified guest reviews.
                  </td>
                </tr>
              ) : (
                testimonials.map((t, idx) => (
                  <tr
                    key={t.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    {/* Order */}
                    <td className="w-16 px-4 py-3 text-center">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move ${t.guestName} review up`}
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
                          disabled={idx === testimonials.length - 1}
                          aria-label={`Move ${t.guestName} review down`}
                          className="rounded p-1 text-muted-foreground hover:bg-card hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Guest & Quote */}
                    <td className="max-w-sm px-4 py-3">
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
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand">
                            {t.guestName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-ink">
                            {t.guestName}
                          </div>
                          {t.location && (
                            <div className="text-[11px] text-muted-foreground">
                              {t.location}
                            </div>
                          )}
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground italic">
                            &quot;{t.quote}&quot;
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Rating */}
                    <td className="px-4 py-3">
                      {t.rating ? (
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: t.rating }).map((_, i) => (
                            <Star
                              key={i}
                              className="size-3.5 fill-amber-400 text-amber-400"
                            />
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground/60">—</span>
                      )}
                    </td>

                    {/* Room Type Tag */}
                    <td className="px-4 py-3 text-muted-foreground">
                      {t.roomTypeName || 'Property Wide'}
                    </td>

                    {/* Placement */}
                    <td className="px-4 py-3">
                      {t.isFeatured ? (
                        <span className="inline-flex items-center gap-1 rounded bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">
                          ★ Home Featured
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          Room / About
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          t.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {t.isActive ? 'Published' : 'Draft'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedTestimonial(t);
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
                          onClick={() => void handleDelete(t)}
                          className="h-8 gap-1 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <TestimonialDialog
        testimonial={selectedTestimonial}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedTestimonial(null);
        }}
        onSave={loadData}
        roomTypes={roomTypes}
      />
    </div>
  );
}
