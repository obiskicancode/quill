'use client';

import NextImage from 'next/image';
import { Edit, Image as ImageIcon, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { ServiceError } from '@/app/api/services/base.service';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { FacilityDialog } from '@/components/admin/content/FacilityDialog';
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
  useDeleteFacility,
  useFacilities,
  useReorderFacilities,
} from '@/hooks/services/admin/use-content';
import type { FacilityAdminItem } from '@/types/content-admin.types';

export default function FacilitiesAdminPage() {
  const reorderFacilitiesMutation = useReorderFacilities();
  const deleteFacilityMutation = useDeleteFacility();

  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedFacility, setSelectedFacility] =
    useState<FacilityAdminItem | null>(null);

  const [isDeleting, setIsDeleting] = useState(false);

  // Aria-live announcement for reordering
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadFacilities,
  } = useFacilities();
  const facilities = data ?? [];

  async function handleMove(index: number, direction: 'up' | 'down') {
    if (reorderFacilitiesMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= facilities.length) return;

    const reordered = [...facilities];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setReorderAnnouncement(
      `${moved.name} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await reorderFacilitiesMutation.mutateAsync([
        reordered.map((item) => item.id),
      ]);
    } catch {
      toast.add({
        title: ERROR_MESSAGES.REORDER_ERROR,
        description: ERROR_MESSAGES.FAILED_TO_PERSIST_ORDER,
        type: 'error',
      });
      loadFacilities();
    }
  }

  async function handleDelete(facility: FacilityAdminItem, detach = false) {
    if (deleteFacilityMutation.isPending) return;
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
      await deleteFacilityMutation.mutateAsync([facility.id, detach]);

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
        title: ERROR_MESSAGES.DELETE_FAILED,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_DELETING_FACILITY,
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

      <div className="sr-only" aria-live="polite">
        {reorderAnnouncement}
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-small font-semibold text-ink">
            Hotel Facilities ({facilities.length})
          </h2>
          <p className="text-caption text-muted-foreground">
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
          className="min-h-9 gap-1.5 bg-primary px-3.5 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Facility
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-4 py-3">Order</TableHead>
                <TableHead className="px-4 py-3">Facility & Details</TableHead>
                <TableHead className="px-4 py-3">Hours & Pricing</TableHead>
                <TableHead className="px-4 py-3">Gallery Photos</TableHead>
                <TableHead className="px-4 py-3">Status</TableHead>
                <TableHead className="px-4 py-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line">
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading facilities...
                  </TableCell>
                </TableRow>
              ) : facilities.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No facilities created yet. Click &quot;Add Facility&quot; to
                    add your first.
                  </TableCell>
                </TableRow>
              ) : (
                facilities.map((f, idx) => (
                  <TableRow
                    key={f.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    <TableCell className="w-16 px-4 py-3 text-center">
                      <ReorderButtons
                        label={`${f.name}`}
                        index={idx}
                        count={facilities.length}
                        showPosition={true}
                        onMove={(direction) => handleMove(idx, direction)}
                      />
                    </TableCell>

                    <TableCell className="px-4 py-3">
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
                          <div className="text-small font-semibold text-ink">
                            {f.name}
                          </div>
                          <div className="font-mono text-caption text-muted-foreground">
                            slug: {f.slug}
                          </div>
                          {f.ctaTopic && (
                            <span className="text-caption font-medium text-brand-ink">
                              Enquiry: {f.ctaTopic.replace('_', ' ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      <div className="font-medium text-ink">
                        {f.openingHours || 'Open daily'}
                      </div>
                      <div className="mt-0.5 text-caption text-muted-foreground capitalize">
                        {f.pricing === 'free'
                          ? 'Complimentary'
                          : f.priceNote || f.pricing}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-control bg-muted px-2 py-0.5 text-caption text-muted-foreground">
                        <ImageIcon className="size-3" />
                        {f.linkedGalleryCount} photo(s)
                      </span>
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
                            setSelectedFacility(f);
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
                          disabled={isDeleting}
                          onClick={() => handleDelete(f)}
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

      <FacilityDialog
        facility={selectedFacility}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedFacility(null);
        }}
      />
    </div>
  );
}
