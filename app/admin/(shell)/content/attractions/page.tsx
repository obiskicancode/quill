'use client';

import NextImage from 'next/image';
import { Edit, MapPin, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { AttractionDialog } from '@/components/admin/content/AttractionDialog';
import { ContentNav } from '@/components/admin/content/ContentNav';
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
  useAttractions,
  useDeleteAttraction,
  useReorderAttractions,
} from '@/hooks/services/admin/use-content';
import type { NearbyAttractionAdminItem } from '@/types/content-admin.types';

export default function AttractionsAdminPage() {
  const reorderAttractionsMutation = useReorderAttractions();
  const deleteAttractionMutation = useDeleteAttraction();

  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedAttraction, setSelectedAttraction] =
    useState<NearbyAttractionAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadAttractions,
  } = useAttractions();
  const attractions = data ?? [];

  async function handleMove(index: number, direction: 'up' | 'down') {
    if (reorderAttractionsMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= attractions.length) return;

    const reordered = [...attractions];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setReorderAnnouncement(
      `${moved.name} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await reorderAttractionsMutation.mutateAsync([
        reordered.map((item) => item.id),
      ]);
    } catch {
      toast.add({
        title: ERROR_MESSAGES.REORDER_ERROR,
        description: ERROR_MESSAGES.FAILED_TO_PERSIST_ORDER,
        type: 'error',
      });
      loadAttractions();
    }
  }

  async function handleDelete(a: NearbyAttractionAdminItem) {
    if (deleteAttractionMutation.isPending) return;
    if (
      !(await confirm({
        title: 'Delete attraction?',
        description: `Are you sure you want to remove ${a.name}?`,
        confirmLabel: 'Delete attraction',
        tone: 'danger',
      }))
    )
      return;
    try {
      await deleteAttractionMutation.mutateAsync([a.id]);

      toast.add({
        title: 'Deleted',
        description: 'Attraction removed.',
        type: 'success',
      });
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.DELETE_ERROR,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_DELETING_ATTRACTION,
        type: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nearby Attractions"
        description="Local attractions, shopping destinations, beaches, and landmarks displayed in the surroundings section."
      />

      <ContentNav />
      {error && (
        <div role="alert" className="text-destructive">
          {error.message}{' '}
          <Button variant="secondary" onClick={() => void loadAttractions()}>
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
            Nearby Attractions ({attractions.length})
          </h2>
          <p className="text-caption text-muted-foreground">
            Attractions have no draft toggle and are automatically displayed on
            the public About and Surroundings sections.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setSelectedAttraction(null);
            setIsDialogOpen(true);
          }}
          className="min-h-9 gap-1.5 bg-primary px-3.5 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Attraction
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-4 py-3">Order</TableHead>
                <TableHead className="px-4 py-3">Attraction & Photo</TableHead>
                <TableHead className="px-4 py-3">Distance</TableHead>
                <TableHead className="px-4 py-3">Description</TableHead>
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
                    Loading attractions...
                  </TableCell>
                </TableRow>
              ) : attractions.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No attractions added yet. Click &quot;Add Attraction&quot;
                    to guide guests to local spots.
                  </TableCell>
                </TableRow>
              ) : (
                attractions.map((a, idx) => (
                  <TableRow
                    key={a.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    <TableCell className="w-16 px-4 py-3 text-center">
                      <ReorderButtons
                        label={`${a.name}`}
                        index={idx}
                        count={attractions.length}
                        showPosition={true}
                        onMove={(direction) => handleMove(idx, direction)}
                      />
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {a.imageUrl ? (
                          <NextImage
                            unoptimized
                            width={640}
                            height={480}
                            src={a.imageUrl}
                            alt={a.imageAlt || a.name}
                            className="size-12 shrink-0 rounded-md border border-line object-cover"
                          />
                        ) : (
                          <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-line bg-muted text-muted-foreground">
                            <MapPin className="size-5" />
                          </div>
                        )}
                        <div>
                          <div className="text-small font-semibold text-ink">
                            {a.name}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3 font-medium text-muted-foreground">
                      {a.distance || 'Nearby'}
                    </TableCell>

                    <TableCell className="line-clamp-2 max-w-sm px-4 py-3 text-muted-foreground">
                      {a.description || '—'}
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedAttraction(a);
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
                          onClick={() => void handleDelete(a)}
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

      <AttractionDialog
        attraction={selectedAttraction}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedAttraction(null);
        }}
      />
    </div>
  );
}
