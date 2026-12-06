'use client';

import NextImage from 'next/image';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Edit, MapPin, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { AttractionDialog } from '@/components/admin/content/AttractionDialog';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { toast } from '@/components/ui/toast';
import { useAttractions } from '@/hooks/services/admin/use-content';
import { queryKeys } from '@/hooks/services/query-keys';
import type { NearbyAttractionAdminItem } from '@/types/content-admin.types';

export default function AttractionsAdminPage() {
  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedAttraction, setSelectedAttraction] =
    useState<NearbyAttractionAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const queryClient = useQueryClient();
  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadAttractions,
  } = useAttractions();
  const attractions = data ?? [];

  async function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= attractions.length) return;

    const reordered = [...attractions];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    queryClient.setQueryData(queryKeys.admin.content.attractions(), reordered);
    setReorderAnnouncement(
      `${moved.name} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await adminService.reorderAttractions(reordered.map((item) => item.id));
    } catch {
      toast.add({
        title: 'Reorder error',
        description: 'Failed to persist order.',
        type: 'error',
      });
      loadAttractions();
    }
  }

  async function handleDelete(a: NearbyAttractionAdminItem) {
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
      await adminService.deleteAttraction(a.id);

      toast.add({
        title: 'Deleted',
        description: 'Attraction removed.',
        type: 'success',
      });
      loadAttractions();
    } catch (err) {
      toast.add({
        title: 'Delete error',
        description:
          err instanceof Error ? err.message : 'Error deleting attraction.',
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
          <h2 className="text-sm font-semibold text-ink">
            Nearby Attractions ({attractions.length})
          </h2>
          <p className="text-xs text-muted-foreground">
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
          className="min-h-9 gap-1.5 bg-brand px-3.5 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Attraction
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Attraction & Photo</th>
                <th className="px-4 py-3">Distance</th>
                <th className="px-4 py-3">Description</th>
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
                    Loading attractions...
                  </td>
                </tr>
              ) : attractions.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No attractions added yet. Click &quot;Add Attraction&quot;
                    to guide guests to local spots.
                  </td>
                </tr>
              ) : (
                attractions.map((a, idx) => (
                  <tr
                    key={a.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    {/* Order */}
                    <td className="w-16 px-4 py-3 text-center">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move ${a.name} up`}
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
                          disabled={idx === attractions.length - 1}
                          aria-label={`Move ${a.name} down`}
                          className="rounded p-1 text-muted-foreground hover:bg-card hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Attraction Info */}
                    <td className="px-4 py-3">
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
                          <div className="text-sm font-semibold text-ink">
                            {a.name}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Distance */}
                    <td className="px-4 py-3 font-medium text-muted-foreground">
                      {a.distance || 'Nearby'}
                    </td>

                    {/* Description */}
                    <td className="line-clamp-2 max-w-sm px-4 py-3 text-muted-foreground">
                      {a.description || '—'}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedAttraction(a);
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
                          onClick={() => void handleDelete(a)}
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

      <AttractionDialog
        attraction={selectedAttraction}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedAttraction(null);
        }}
        onSave={loadAttractions}
      />
    </div>
  );
}
