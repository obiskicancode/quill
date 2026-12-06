'use client';

import NextImage from 'next/image';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Edit,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { FacilityDialog } from '@/components/admin/content/FacilityDialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { toast } from '@/components/ui/toast';
import { useFacilities } from '@/hooks/services/admin/use-content';
import { queryKeys } from '@/hooks/services/query-keys';
import type { FacilityAdminItem } from '@/types/content-admin.types';

export default function FacilitiesAdminPage() {
  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedFacility, setSelectedFacility] =
    useState<FacilityAdminItem | null>(null);

  const [isDeleting, setIsDeleting] = useState(false);

  // Aria-live announcement for reordering
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const queryClient = useQueryClient();
  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadFacilities,
  } = useFacilities();
  const facilities = data ?? [];

  async function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= facilities.length) return;

    const reordered = [...facilities];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    queryClient.setQueryData(queryKeys.admin.content.facilities(), reordered);
    setReorderAnnouncement(
      `${moved.name} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await adminService.reorderFacilities(reordered.map((item) => item.id));
    } catch {
      toast.add({
        title: 'Reorder error',
        description: 'Failed to persist order.',
        type: 'error',
      });
      loadFacilities();
    }
  }

  async function handleDelete(facility: FacilityAdminItem, detach = false) {
    if (
      !detach &&
      !(await confirm({
        title: 'Delete facility?',
        description: `Remove ${facility.name}?`,
        confirmLabel: 'Delete facility',
        tone: 'danger',
      }))
    )
      return;
    setIsDeleting(true);
    try {
      await adminService.deleteFacility(facility.id, detach);

      toast.add({
        title: 'Deleted',
        description: 'Facility removed successfully.',
        type: 'success',
      });

      loadFacilities();
    } catch (err) {
      const linkedImageCount =
        err instanceof ServiceError
          ? Number(err.body?.linkedImageCount ?? 0)
          : 0;
      if (!detach && linkedImageCount > 0) {
        if (
          await confirm({
            title: 'Detach photos and delete facility?',
            description: `This facility is linked to ${linkedImageCount} gallery photos. Detach them before deleting?`,
            confirmLabel: 'Detach and delete',
            tone: 'danger',
          })
        )
          await handleDelete(facility, true);
        return;
      }

      toast.add({
        title: 'Delete failed',
        description:
          err instanceof Error ? err.message : 'Error deleting facility.',
        type: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Facilities & Amenities"
        description="Manage hotel facilities, swimming pool, wellness lounge, opening hours, and booking enquiry topics."
      />

      <ContentNav />
      {error && (
        <div role="alert" className="text-destructive">
          {error.message}{' '}
          <Button variant="secondary" onClick={() => void loadFacilities()}>
            Retry
          </Button>
        </div>
      )}

      {/* Screen-reader aria-live announcement */}
      <div className="sr-only" aria-live="polite">
        {reorderAnnouncement}
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Hotel Facilities ({facilities.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Use the Move Up and Move Down buttons to control the public display
            order.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setSelectedFacility(null);
            setIsDialogOpen(true);
          }}
          className="min-h-9 gap-1.5 bg-brand px-3.5 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Facility
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Facility & Details</th>
                <th className="px-4 py-3">Hours & Pricing</th>
                <th className="px-4 py-3">Gallery Photos</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading facilities...
                  </td>
                </tr>
              ) : facilities.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No facilities created yet. Click &quot;Add Facility&quot; to
                    add your first.
                  </td>
                </tr>
              ) : (
                facilities.map((f, idx) => (
                  <tr
                    key={f.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    {/* Order Controls */}
                    <td className="w-16 px-4 py-3 text-center">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move ${f.name} up`}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-card hover:text-ink disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <span className="w-4 font-semibold text-ink">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'down')}
                          disabled={idx === facilities.length - 1}
                          aria-label={`Move ${f.name} down`}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-card hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Facility Info */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {f.imageUrl ? (
                          <NextImage
                            unoptimized
                            width={640}
                            height={480}
                            src={f.imageUrl}
                            alt={f.imageAlt || f.name}
                            className="size-12 shrink-0 rounded-md border border-line object-cover"
                          />
                        ) : (
                          <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-line bg-muted text-muted-foreground">
                            <Sparkles className="size-5" />
                          </div>
                        )}
                        <div>
                          <div className="text-sm font-semibold text-ink">
                            {f.name}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            slug: {f.slug}
                          </div>
                          {f.ctaTopic && (
                            <span className="text-[10px] font-medium text-brand">
                              Enquiry: {f.ctaTopic.replace('_', ' ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Hours & Pricing */}
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">
                        {f.openingHours || 'Open daily'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground capitalize">
                        {f.pricing === 'free'
                          ? 'Complimentary'
                          : f.priceNote || f.pricing}
                      </div>
                    </td>

                    {/* Linked Gallery Photos */}
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        <ImageIcon className="size-3" />
                        {f.linkedGalleryCount} photo(s)
                      </span>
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
                            setSelectedFacility(f);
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
                          disabled={isDeleting}
                          onClick={() => handleDelete(f)}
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

      {/* Facility Create/Edit Dialog */}
      <FacilityDialog
        facility={selectedFacility}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedFacility(null);
        }}
        onSave={loadFacilities}
      />

      {/* Delete Conflict Dialog (when linked photos exist) */}
    </div>
  );
}
