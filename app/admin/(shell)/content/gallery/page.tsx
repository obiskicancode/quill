'use client';

import NextImage from 'next/image';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Edit,
  Image as ImageIcon,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { GalleryBulkBar } from '@/components/admin/content/GalleryBulkBar';
import { GalleryUploadModal } from '@/components/admin/content/GalleryUploadModal';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import {
  useAdminGallery,
  useFacilities,
} from '@/hooks/services/admin/use-content';
import { useRoomTypes } from '@/hooks/services/admin/use-inventory';
import { queryKeys } from '@/hooks/services/query-keys';
import {
  GalleryBulkSchema,
  GalleryUpdateSchema,
} from '@/schemas/content-admin.schema';
import type { GalleryAdminItem } from '@/types/content-admin.types';

const CATEGORIES = [
  'rooms',
  'facilities',
  'exterior',
  'dining',
  'events',
  'surroundings',
  'other',
];

export default function GalleryAdminPage() {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(1);
  const [isSavingImage, setIsSavingImage] = useState(false);
  // Filters
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState('all');
  const [facilityFilter, setFacilityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: roomTypes = [] } = useRoomTypes();
  const { data: facilitiesList = [] } = useFacilities();

  // Modals & Sheets
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [editingImage, setEditingImage] = useState<GalleryAdminItem | null>(
    null,
  );

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Delete state

  // Aria live announcement
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const params = new URLSearchParams();
  if (categoryFilter !== 'all') params.set('category', categoryFilter);
  if (roomTypeFilter !== 'all') params.set('roomTypeId', roomTypeFilter);
  if (facilityFilter !== 'all') params.set('facilityId', facilityFilter);
  if (statusFilter !== 'all') params.set('status', statusFilter);
  if (searchQuery.trim()) params.set('search', searchQuery.trim());
  params.set('limit', '30');
  params.set('page', String(currentPage));

  const galleryQuery = params.toString();
  const {
    data,
    isPending: isLoading,
    error,
    refetch: loadImages,
  } = useAdminGallery(galleryQuery);
  const images = data?.items ?? [];
  const stats = data?.stats ?? {
    overallTotal: 0,
    maxImages: 200,
    limitReached: false,
  };
  const pagination = data?.pagination;

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }

  function handleSelectAll() {
    if (selectedIds.length === images.length) {
      setSelectedIds([]);
      setLiveAnnouncement('Cleared all selections.');
    } else {
      setSelectedIds(images.map((i) => i.id));
      setLiveAnnouncement(
        `Selected ${images.length} photos on the current page.`,
      );
    }
  }

  async function handleBulkAction(
    action: string,
    extra?: Record<string, unknown>,
  ) {
    try {
      const res = await adminService.bulkGallery(
        GalleryBulkSchema.parse({
          ids: selectedIds,
          action,
          ...extra,
        }),
      );

      const data = res;

      if (data.data?.blockedCount > 0) {
        toast.add({
          title: 'Action completed with warnings',
          description: `Updated ${data.data.processedCount} photos. ${data.data.blockedCount} photo(s) were protected or missing alt text.`,
          type: 'warning',
        });
      } else {
        toast.add({
          title: 'Success',
          description: `Bulk ${action} applied to ${selectedIds.length} photos.`,
          type: 'success',
        });
      }

      setSelectedIds([]);
      loadImages();
    } catch (err) {
      toast.add({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Bulk action failed',
        type: 'error',
      });
    }
  }

  async function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= images.length) return;

    const reordered = [...images];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    queryClient.setQueryData(queryKeys.admin.content.gallery(galleryQuery), {
      ...data,
      items: reordered,
    });
    setLiveAnnouncement(
      `Photo moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await adminService.reorderGallery(reordered.map((i) => i.id));
    } catch {
      toast.add({
        title: 'Reorder error',
        description: 'Failed to persist order.',
        type: 'error',
      });
      loadImages();
    }
  }

  async function handleDeleteSingle(image: GalleryAdminItem) {
    if (
      !(await confirm({
        title: 'Delete photo?',
        description: `Permanently remove this photo from the gallery?`,
        confirmLabel: 'Delete photo',
        tone: 'danger',
      }))
    )
      return;
    try {
      await adminService.deleteGallery(image.id);

      toast.add({
        title: 'Deleted',
        description: 'Photo removed from gallery.',
        type: 'success',
      });
      loadImages();
    } catch (err) {
      toast.add({
        title: 'Delete blocked',
        description: err instanceof Error ? err.message : 'Delete failed.',
        type: 'error',
      });
    }
  }

  async function handleSaveImageEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingImage || isSavingImage) return;

    if (
      editingImage.isActive &&
      (!editingImage.altText || editingImage.altText.trim() === '')
    ) {
      toast.add({
        title: 'Alt text required',
        description: 'Alt text is required before publishing a gallery photo.',
        type: 'warning',
      });
      return;
    }

    setIsSavingImage(true);
    try {
      await adminService.updateGallery(
        editingImage.id,
        GalleryUpdateSchema.parse({
          category: editingImage.category,
          title: editingImage.title || null,
          altText: editingImage.altText,
          caption: editingImage.caption || null,
          roomTypeId: editingImage.roomTypeId || null,
          facilityId: editingImage.facilityId || null,
          isActive: editingImage.isActive,
        }),
      );

      toast.add({
        title: 'Saved',
        description: 'Photo details updated.',
        type: 'success',
      });
      setEditingImage(null);
      loadImages();
    } catch (err) {
      toast.add({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Save failed',
        type: 'error',
      });
    } finally {
      setIsSavingImage(false);
    }
  }

  return (
    <div className="space-y-6 pb-24">
      <PageHeader
        title="Photo Gallery"
        description="Manage the hotel image library, responsive WebP photos, accessibility alt texts, and categorization."
      />

      <ContentNav />
      {error && (
        <p role="alert" className="text-destructive">
          {error.message}
        </p>
      )}

      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Soft Limit Warning Banner */}
      {stats.limitReached && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-card border border-amber-500/20 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
            <span>
              <strong>Soft Limit Reached:</strong> The photo library has reached
              the recommended limit of {stats.maxImages} photos (
              {stats.overallTotal} total). Consider archiving older photos to
              preserve fast load times.
            </span>
          </div>
        </div>
      )}

      {/* Action Strip: Category Tabs & Upload Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Category Tabs */}
        <div className="scrollbar-hidden flex items-center gap-1 overflow-x-auto rounded-lg border border-line bg-card p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setCurrentPage(1);
              setSelectedIds([]);
            }}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              categoryFilter === 'all'
                ? 'bg-brand text-white shadow-xs'
                : 'text-muted-foreground hover:text-ink'
            }`}
          >
            All Categories
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategoryFilter(c);
                setCurrentPage(1);
                setSelectedIds([]);
              }}
              className={`rounded-md px-3 py-1.5 capitalize transition-colors ${
                categoryFilter === c
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-muted-foreground hover:text-ink'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setIsUploadModalOpen(true)}
          className="min-h-9 gap-1.5 bg-brand px-3.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-brand-hover"
        >
          <Upload className="size-4" />
          Upload Photos
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <Card className="rounded-card border-line bg-card p-3.5 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
                setSelectedIds([]);
              }}
              placeholder="Search captions & alt text..."
              className="h-9 pl-9 text-xs"
            />
          </div>

          <select
            value={roomTypeFilter}
            onChange={(e) => {
              setRoomTypeFilter(e.target.value);
              setCurrentPage(1);
              setSelectedIds([]);
            }}
            className="h-9 rounded-md border border-line bg-card px-2.5 text-xs"
          >
            <option value="all">All Room Types</option>
            {roomTypes.map((r) => (
              <option key={r.id} value={r.id}>
                Room: {r.name}
              </option>
            ))}
          </select>

          <select
            value={facilityFilter}
            onChange={(e) => {
              setFacilityFilter(e.target.value);
              setCurrentPage(1);
              setSelectedIds([]);
            }}
            className="h-9 rounded-md border border-line bg-card px-2.5 text-xs"
          >
            <option value="all">All Facilities</option>
            {facilitiesList.map((f) => (
              <option key={f.id} value={f.id}>
                Facility: {f.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
              setSelectedIds([]);
            }}
            className="h-9 rounded-md border border-line bg-card px-2.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published Only</option>
            <option value="draft">Drafts Only</option>
          </select>
        </div>
      </Card>

      {/* Gallery Grid Controls */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSelectAll}
            className="flex items-center gap-1.5 font-semibold text-ink transition-colors hover:text-brand"
          >
            <CheckSquare className="size-4" />
            {selectedIds.length === images.length && images.length > 0
              ? 'Deselect All'
              : 'Select All on Page'}
          </button>
          <span>•</span>
          <span>Showing {images.length} photo(s)</span>
        </div>

        <span className="text-[11px] italic">
          Ordering applies within each category.
        </span>
      </div>

      {/* Grid of Photo Cards */}
      {isLoading ? (
        <div className="py-20 text-center text-xs text-muted-foreground">
          Loading gallery photos...
        </div>
      ) : images.length === 0 ? (
        <Card className="space-y-3 rounded-card border-dashed border-line bg-card/50 p-12 text-center">
          <div className="mx-auto w-fit rounded-full bg-brand/10 p-3 text-brand">
            <ImageIcon className="size-6" />
          </div>
          <h3 className="text-sm font-semibold text-ink">
            Upload your first photos
          </h3>
          <p className="mx-auto max-w-sm text-xs text-muted-foreground">
            Build Dela Hotel&apos;s photo library. Upload room photos,
            amenities, exterior views, and local surroundings.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsUploadModalOpen(true)}
            className="min-h-9 bg-brand px-4 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
          >
            Upload Photos
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {images.map((img, idx) => {
            const isSelected = selectedIds.includes(img.id);
            const needsAlt = !img.altText || img.altText.trim() === '';

            return (
              <Card
                key={img.id}
                className={`group relative overflow-hidden rounded-card border-line bg-card shadow-2xs transition-all ${
                  isSelected
                    ? 'border-brand ring-2 ring-brand'
                    : 'hover:border-brand/40'
                }`}
              >
                {/* Thumbnail Image */}
                <div className="relative aspect-4/3 overflow-hidden bg-muted">
                  <NextImage
                    unoptimized
                    width={640}
                    height={480}
                    src={img.thumbnailUrl || img.imageUrl}
                    alt={img.altText || 'Gallery photo'}
                    className="size-full object-cover transition-transform group-hover:scale-105"
                  />

                  {/* Multi-select checkbox */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(img.id)}
                    aria-label={isSelected ? 'Deselect photo' : 'Select photo'}
                    className={`absolute top-2 left-2 flex size-6 items-center justify-center rounded border transition-all ${
                      isSelected
                        ? 'border-brand bg-brand text-white'
                        : 'border-white/60 bg-black/40 text-transparent hover:bg-black/60'
                    }`}
                  >
                    <Check className="size-3.5 stroke-[3]" />
                  </button>

                  {/* Category Badge */}
                  <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white capitalize backdrop-blur-xs">
                    {img.category}
                  </span>

                  {/* Status Badge */}
                  <span
                    className={`absolute top-2 right-2 rounded px-2 py-0.5 text-[10px] font-semibold text-white ${
                      img.isActive ? 'bg-success' : 'bg-muted-foreground'
                    }`}
                  >
                    {img.isActive ? 'Published' : 'Draft'}
                  </span>
                </div>

                {/* Card Content & Metadata */}
                <div className="space-y-2 p-3 text-xs">
                  {/* Needs alt text alert */}
                  {needsAlt && (
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-destructive">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>Needs alt text</span>
                    </div>
                  )}

                  {img.isOgImage && (
                    <div className="text-[10px] font-semibold text-brand">
                      ★ Active Page OG Image
                    </div>
                  )}

                  {img.isRoomCover && (
                    <div className="text-[10px] font-semibold text-emerald-600">
                      ★ Room Type Cover Photo
                    </div>
                  )}

                  <p
                    className="truncate font-medium text-ink"
                    title={img.title || img.altText}
                  >
                    {img.title || img.altText || 'Untitled Photo'}
                  </p>

                  <div className="truncate text-[11px] text-muted-foreground">
                    {img.roomTypeName
                      ? `Room: ${img.roomTypeName}`
                      : img.facilityName
                        ? `Facility: ${img.facilityName}`
                        : 'Property Wide'}
                  </div>

                  {/* Actions & Ordering Row */}
                  <div className="flex items-center justify-between border-t border-line/60 pt-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 'up')}
                        disabled={idx === 0}
                        aria-label="Move photo up"
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-ink disabled:opacity-30"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 'down')}
                        disabled={idx === images.length - 1}
                        aria-label="Move photo down"
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-ink disabled:opacity-30"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingImage(img)}
                        className="h-7 px-2 text-xs"
                      >
                        <Edit className="mr-1 size-3.5" />
                        Edit
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteSingle(img)}
                        className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Floating Bulk Bar */}
      <GalleryBulkBar
        selectedCount={selectedIds.length}
        totalOnPage={images.length}
        onClear={() => setSelectedIds([])}
        onBulkAction={handleBulkAction}
        categories={CATEGORIES}
      />

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={currentPage <= 1 || isLoading}
            onClick={() => {
              setCurrentPage(currentPage - 1);
              setSelectedIds([]);
            }}
          >
            Previous
          </Button>
          <span className="text-small">
            Page {currentPage} of {pagination.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={currentPage >= pagination.totalPages || isLoading}
            onClick={() => {
              setCurrentPage(currentPage + 1);
              setSelectedIds([]);
            }}
          >
            Next
          </Button>
        </div>
      )}
      {/* Multi-file Upload Modal */}
      <GalleryUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUploaded={loadImages}
        categories={CATEGORIES}
        roomTypes={roomTypes}
        facilities={facilitiesList}
      />

      {/* Edit Photo Details Side Sheet */}
      {editingImage && (
        <Sheet
          open={Boolean(editingImage)}
          onOpenChange={(open) => {
            if (!open && !isSavingImage) setEditingImage(null);
          }}
        >
          <SheetContent
            size="md"
            showCloseButton={false}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <SheetTitle className="text-sm font-semibold text-ink">
                Edit Photo Details
              </SheetTitle>
              <button
                type="button"
                onClick={() => setEditingImage(null)}
                className="rounded-md p-1 text-muted-foreground hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveImageEdit}
              className="flex-1 space-y-4 overflow-y-auto p-5 text-xs"
            >
              {/* Image Preview */}
              <div className="relative aspect-video overflow-hidden rounded-lg border border-line bg-muted">
                <NextImage
                  unoptimized
                  width={640}
                  height={480}
                  src={editingImage.imageUrl}
                  alt={editingImage.altText}
                  className="size-full object-cover"
                />
              </div>

              <div>
                <Label htmlFor="edit-alt">
                  Alt Text (Required before publishing) *
                </Label>
                <Input
                  id="edit-alt"
                  value={editingImage.altText}
                  onChange={(e) =>
                    setEditingImage({
                      ...editingImage,
                      altText: e.target.value,
                    })
                  }
                  placeholder="Describe this image for screen readers"
                  className="mt-1 h-9 text-xs"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Tip: Describe what is visible (e.g. &quot;Spacious master
                  bedroom with king-sized bed and city balcony view&quot;).
                </p>
              </div>

              <div>
                <Label htmlFor="edit-caption">Caption (Optional)</Label>
                <textarea
                  id="edit-caption"
                  value={editingImage.caption || ''}
                  onChange={(e) =>
                    setEditingImage({
                      ...editingImage,
                      caption: e.target.value,
                    })
                  }
                  placeholder="Public caption shown under photo in lightbox..."
                  rows={2}
                  className="mt-1 w-full rounded-md border border-line bg-card p-2 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="edit-category">Category</Label>
                  <select
                    id="edit-category"
                    value={editingImage.category}
                    onChange={(e) =>
                      setEditingImage({
                        ...editingImage,
                        category: e.target.value,
                      })
                    }
                    className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label htmlFor="edit-room-type">Room Type Tag</Label>
                  <select
                    id="edit-room-type"
                    value={editingImage.roomTypeId || ''}
                    onChange={(e) =>
                      setEditingImage({
                        ...editingImage,
                        roomTypeId: e.target.value || null,
                      })
                    }
                    className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-xs"
                  >
                    <option value="">None / Property Wide</option>
                    {roomTypes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label htmlFor="edit-facility">Facility Tag</Label>
                <select
                  id="edit-facility"
                  value={editingImage.facilityId || ''}
                  onChange={(e) =>
                    setEditingImage({
                      ...editingImage,
                      facilityId: e.target.value || null,
                    })
                  }
                  className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-xs"
                >
                  <option value="">None</option>
                  {facilitiesList.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Published Toggle */}
              <div className="flex items-center justify-between rounded-lg border border-line p-3">
                <div>
                  <p className="font-semibold text-ink">
                    Publish in Public Gallery
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Unpublished photos remain drafts and do not show on the
                    website.
                  </p>
                </div>
                <Switch
                  checked={editingImage.isActive}
                  onCheckedChange={(checked) =>
                    setEditingImage({ ...editingImage, isActive: checked })
                  }
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditingImage(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingImage}
                  size="sm"
                  className="h-8 bg-brand px-4 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
                >
                  Save Changes
                </Button>
              </div>
            </form>
          </SheetContent>
        </Sheet>
      )}

      {/* Single Delete Confirm Dialog */}
    </div>
  );
}
