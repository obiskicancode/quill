'use client';

import NextImage from 'next/image';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Edit,
  Image as ImageIcon,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { GalleryBulkBar } from '@/components/admin/content/GalleryBulkBar';
import { GalleryUploadModal } from '@/components/admin/content/GalleryUploadModal';
import { PageHeader } from '@/components/admin/PageHeader';
import { ReorderButtons } from '@/components/admin/ReorderButtons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { useConfirm } from '@/components/ui/confirm';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAdminGallery,
  useBulkGallery,
  useDeleteGallery,
  useFacilities,
  useReorderGallery,
  useUpdateGallery,
} from '@/hooks/services/admin/use-content';
import { useRoomTypes } from '@/hooks/services/admin/use-inventory';
import { useUrlQuery } from '@/hooks/use-url-query';
import { queryEnum, queryInteger, queryUuid } from '@/lib/url-query';
import {
  GalleryBulkSchema,
  GalleryCategoryEnum,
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
  const form = useForm<
    z.input<typeof GalleryUpdateSchema>,
    unknown,
    z.output<typeof GalleryUpdateSchema>
  >({
    resolver: zodResolver(GalleryUpdateSchema),
    defaultValues: {
      category: 'other',
      altText: '',
      caption: '',
      isActive: true,
    },
  });
  const bulkGalleryMutation = useBulkGallery();
  const reorderGalleryMutation = useReorderGallery();
  const deleteGalleryMutation = useDeleteGallery();
  const updateGalleryMutation = useUpdateGallery();

  const confirm = useConfirm();
  const { params: urlParams, updateQuery } = useUrlQuery();
  const currentPage = queryInteger(urlParams, 'page', 1);
  const setCurrentPage = (page: number) =>
    updateQuery({ page: page === 1 ? null : page });
  const isSavingImage =
    form.formState.isSubmitting || updateGalleryMutation.isPending;
  const categoryFilter = queryEnum(
    urlParams,
    'category',
    [
      'all',
      'rooms',
      'facilities',
      'exterior',
      'dining',
      'events',
      'surroundings',
      'other',
    ] as const,
    'all',
  );
  const roomTypeFilter = queryUuid(urlParams, 'roomTypeId') ?? 'all';
  const facilityFilter = queryUuid(urlParams, 'facilityId') ?? 'all';
  const statusFilter = queryEnum(
    urlParams,
    'status',
    ['all', 'published', 'draft'] as const,
    'all',
  );
  const searchQuery = urlParams.get('search') ?? '';
  function setFilter(key: string, value: string) {
    updateQuery({ [key]: value === 'all' ? null : value, page: null });
  }
  const setCategoryFilter = (value: string) => setFilter('category', value);
  const setRoomTypeFilter = (value: string) => setFilter('roomTypeId', value);
  const setFacilityFilter = (value: string) => setFilter('facilityId', value);
  const setStatusFilter = (value: string) => setFilter('status', value);
  const setSearchQuery = (value: string) =>
    updateQuery({ search: value || null, page: null }, { history: 'replace' });

  const { data: roomTypes = [] } = useRoomTypes();
  const { data: facilitiesList = [] } = useFacilities();

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<GalleryAdminItem | null>(
    null,
  );
  const imageValues = useWatch({ control: form.control });
  const editingImage = selectedImage
    ? { ...selectedImage, ...imageValues }
    : null;
  function setEditingImage(image: GalleryAdminItem | null) {
    setSelectedImage(image);
    if (image)
      form.reset({
        ...image,
        category: GalleryCategoryEnum.parse(image.category),
      });
  }

  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({
    key: '',
    ids: [],
  });
  const selectedIds =
    selection.key === urlParams.toString() ? selection.ids : [];
  function setSelectedIds(next: string[] | ((previous: string[]) => string[])) {
    const key = urlParams.toString();
    setSelection((previous) => ({
      key,
      ids:
        typeof next === 'function'
          ? next(previous.key === key ? previous.ids : [])
          : next,
    }));
  }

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
      const res = await bulkGalleryMutation.mutateAsync([
        GalleryBulkSchema.parse({
          ids: selectedIds,
          action,
          ...extra,
        }),
      ]);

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
        title: ERROR_MESSAGES.ERROR,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.BULK_ACTION_FAILED,
        type: 'error',
      });
    }
  }

  async function handleMove(index: number, direction: 'up' | 'down') {
    if (reorderGalleryMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= images.length) return;

    const reordered = [...images];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setLiveAnnouncement(
      `Photo moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await reorderGalleryMutation.mutateAsync([reordered.map((i) => i.id)]);
    } catch {
      toast.add({
        title: ERROR_MESSAGES.REORDER_ERROR,
        description: ERROR_MESSAGES.FAILED_TO_PERSIST_ORDER,
        type: 'error',
      });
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
      await deleteGalleryMutation.mutateAsync([image.id]);

      toast.add({
        title: 'Deleted',
        description: 'Photo removed from gallery.',
        type: 'success',
      });
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.DELETE_BLOCKED,
        description:
          err instanceof Error ? err.message : ERROR_MESSAGES.DELETE_FAILED_2,
        type: 'error',
      });
    }
  }

  async function submitImage(values: z.output<typeof GalleryUpdateSchema>) {
    if (!selectedImage || updateGalleryMutation.isPending) return;
    try {
      await updateGalleryMutation.mutateAsync([
        selectedImage.id,
        {
          ...values,
          title: values.title || null,
          caption: values.caption || null,
          roomTypeId: values.roomTypeId || null,
          facilityId: values.facilityId || null,
        },
      ]);

      toast.add({
        title: 'Saved',
        description: 'Photo details updated.',
        type: 'success',
      });
      setEditingImage(null);
      loadImages();
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          err instanceof Error ? err.message : ERROR_MESSAGES.SAVE_FAILED_2,
        type: 'error',
      });
    }
  }

  const handleSaveImageEdit = form.handleSubmit(submitImage);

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

      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {stats.limitReached && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-card border border-warning/20 bg-warning/10 p-4 text-caption text-warning"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0 text-warning" />
            <span>
              <strong>Soft Limit Reached:</strong> The photo library has reached
              the recommended limit of {stats.maxImages} photos (
              {stats.overallTotal} total). Consider archiving older photos to
              preserve fast load times.
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="scrollbar-hidden flex items-center gap-1 overflow-x-auto rounded-lg border border-line bg-card p-1 text-caption font-semibold">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSelectedIds([]);
            }}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              categoryFilter === 'all'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-ink'
            }`}
          >
            All Categories
          </Button>
          {CATEGORIES.map((c) => (
            <Button
              variant="ghost"
              size="sm"
              key={c}
              type="button"
              onClick={() => {
                setCategoryFilter(c);
                setSelectedIds([]);
              }}
              className={`rounded-md px-3 py-1.5 capitalize transition-colors ${
                categoryFilter === c
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-ink'
              }`}
            >
              {c}
            </Button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setIsUploadModalOpen(true)}
          className="min-h-9 gap-1.5 bg-primary px-3.5 text-caption font-semibold text-primary-foreground shadow-xs hover:bg-brand-hover"
        >
          <Upload className="size-4" />
          Upload Photos
        </Button>
      </div>

      <Card className="rounded-card border-line bg-card p-3.5 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedIds([]);
              }}
              placeholder="Search captions & alt text..."
              className="h-9 pl-9 text-caption"
            />
          </div>

          <ChoiceSelect
            className="h-9 rounded-md border border-line bg-card px-2.5 text-caption"
            aria-label="room Type"
            value={String(roomTypeFilter ?? '')}
            onValueChange={(next) => {
              setRoomTypeFilter(next);
              setSelectedIds([]);
            }}
            options={[
              { value: String('all'), label: 'All Room Types' },
              ...roomTypes.map((r) => ({
                value: String(r.id),
                label: <>Room: {r.name}</>,
              })),
            ]}
          />

          <ChoiceSelect
            className="h-9 rounded-md border border-line bg-card px-2.5 text-caption"
            aria-label="facility"
            value={String(facilityFilter ?? '')}
            onValueChange={(next) => {
              setFacilityFilter(next);
              setSelectedIds([]);
            }}
            options={[
              { value: String('all'), label: 'All Facilities' },
              ...facilitiesList.map((f) => ({
                value: String(f.id),
                label: <>Facility: {f.name}</>,
              })),
            ]}
          />

          <ChoiceSelect
            className="h-9 rounded-md border border-line bg-card px-2.5 text-caption"
            aria-label="status"
            value={String(statusFilter ?? '')}
            onValueChange={(next) => {
              setStatusFilter(next);
              setSelectedIds([]);
            }}
            options={[
              { value: String('all'), label: 'All Statuses' },
              { value: String('published'), label: 'Published Only' },
              { value: String('draft'), label: 'Drafts Only' },
            ]}
          />
        </div>
      </Card>

      <div className="flex items-center justify-between text-caption text-muted-foreground">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={handleSelectAll}
            className="flex items-center gap-1.5 font-semibold text-ink transition-colors hover:text-brand-ink"
          >
            <CheckSquare className="size-4" />
            {selectedIds.length === images.length && images.length > 0
              ? 'Deselect All'
              : 'Select All on Page'}
          </Button>
          <span>•</span>
          <span>Showing {images.length} photo(s)</span>
        </div>

        <span className="text-caption italic">
          Ordering applies within each category.
        </span>
      </div>

      {isLoading ? (
        <div className="py-20 text-center text-caption text-muted-foreground">
          Loading gallery photos...
        </div>
      ) : images.length === 0 ? (
        <Card className="space-y-3 rounded-card border-dashed border-line bg-card/50 p-12 text-center">
          <div className="mx-auto w-fit rounded-full bg-primary/10 p-3 text-brand-ink">
            <ImageIcon className="size-6" />
          </div>
          <h3 className="text-small font-semibold text-ink">
            Upload your first photos
          </h3>
          <p className="mx-auto max-w-sm text-caption text-muted-foreground">
            Build Quill Apartments&apos; photo library. Upload room photos,
            amenities, exterior views, and local surroundings.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsUploadModalOpen(true)}
            className="min-h-9 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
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
                className={`group relative overflow-hidden rounded-card border-line bg-card shadow-xs transition-all ${
                  isSelected
                    ? 'border-primary ring-2 ring-brand'
                    : 'hover:border-primary/40'
                }`}
              >
                <div className="relative aspect-4/3 overflow-hidden bg-muted">
                  <NextImage
                    unoptimized
                    width={640}
                    height={480}
                    src={img.thumbnailUrl || img.imageUrl}
                    alt={img.altText || 'Gallery photo'}
                    className="size-full object-cover transition-transform group-hover:scale-105"
                  />

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    onClick={() => toggleSelect(img.id)}
                    aria-label={isSelected ? 'Deselect photo' : 'Select photo'}
                    className={`absolute top-2 left-2 flex size-6 items-center justify-center rounded-control border transition-all ${
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-white/60 bg-black/40 text-transparent hover:bg-black/60'
                    }`}
                  >
                    <Check className="size-3.5 stroke-[3]" />
                  </Button>

                  <span className="absolute bottom-2 left-2 rounded-control bg-black/70 px-2 py-0.5 text-caption font-medium text-white capitalize backdrop-blur-xs">
                    {img.category}
                  </span>

                  <span
                    className={`absolute top-2 right-2 rounded-control px-2 py-0.5 text-caption font-semibold text-white ${
                      img.isActive ? 'bg-success' : 'bg-muted-foreground'
                    }`}
                  >
                    {img.isActive ? 'Published' : 'Draft'}
                  </span>
                </div>

                <div className="space-y-2 p-3 text-caption">
                  {needsAlt && (
                    <div className="flex items-center gap-1 text-caption font-semibold text-destructive">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>Needs alt text</span>
                    </div>
                  )}

                  {img.isOgImage && (
                    <div className="text-caption font-semibold text-brand-ink">
                      ★ Active Page OG Image
                    </div>
                  )}

                  {img.isRoomCover && (
                    <div className="text-caption font-semibold text-success">
                      ★ Room Type Cover Photo
                    </div>
                  )}

                  <p
                    className="truncate font-medium text-ink"
                    title={img.title || img.altText}
                  >
                    {img.title || img.altText || 'Untitled Photo'}
                  </p>

                  <div className="truncate text-caption text-muted-foreground">
                    {img.roomTypeName
                      ? `Room: ${img.roomTypeName}`
                      : img.facilityName
                        ? `Facility: ${img.facilityName}`
                        : 'Property Wide'}
                  </div>

                  <div className="flex items-center justify-between border-t border-line/60 pt-2">
                    <ReorderButtons
                      label="photo"
                      index={idx}
                      count={images.length}
                      showPosition={false}
                      onMove={(direction) => handleMove(idx, direction)}
                    />

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingImage(img)}
                        className="h-7 px-2 text-caption"
                      >
                        <Edit className="mr-1 size-3.5" />
                        Edit
                      </Button>

                      <Button
                        aria-label="Delete photo"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteSingle(img)}
                        className="h-7 px-2 text-caption text-destructive hover:bg-destructive/10 hover:text-destructive"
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
      <GalleryUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUploaded={loadImages}
        categories={CATEGORIES}
        roomTypes={roomTypes}
        facilities={facilitiesList}
      />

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
              <SheetTitle className="text-small font-semibold text-ink">
                Edit Photo Details
              </SheetTitle>
              <Button
                aria-label="Close dialog"
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => setEditingImage(null)}
                className="rounded-md p-1 text-muted-foreground hover:text-ink"
              >
                <X className="size-5" />
              </Button>
            </div>

            <form
              noValidate
              onSubmit={handleSaveImageEdit}
              className="flex-1 space-y-4 overflow-y-auto p-5 text-caption"
            >
              <fieldset disabled={isSavingImage} className="contents">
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
                  <>
                    <Input
                      {...form.register('altText')}
                      aria-invalid={Boolean(
                        form.getFieldState('altText', form.formState).error,
                      )}
                      aria-describedby={
                        form.getFieldState('altText', form.formState).error
                          ? 'edit-alt-validation-error'
                          : undefined
                      }
                      id="edit-alt"
                      value={editingImage.altText}
                      onChange={(e) =>
                        form.setValue('altText', e.target.value, {
                          shouldDirty: true,
                        })
                      }
                      placeholder="Describe this image for screen readers"
                      className="mt-1 h-9 text-caption"
                    />
                    {form.getFieldState('altText', form.formState).error && (
                      <p
                        id="edit-alt-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('altText', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
                  <p className="mt-1 text-caption text-muted-foreground">
                    Tip: Describe what is visible (e.g. &quot;Spacious master
                    bedroom with king-sized bed and city balcony view&quot;).
                  </p>
                </div>

                <div>
                  <Label htmlFor="edit-caption">Caption (Optional)</Label>
                  <>
                    <Textarea
                      {...form.register('caption')}
                      aria-invalid={Boolean(
                        form.getFieldState('caption', form.formState).error,
                      )}
                      aria-describedby={
                        form.getFieldState('caption', form.formState).error
                          ? 'edit-caption-validation-error'
                          : undefined
                      }
                      id="edit-caption"
                      value={editingImage.caption || ''}
                      onChange={(e) =>
                        form.setValue('caption', e.target.value, {
                          shouldDirty: true,
                        })
                      }
                      placeholder="Public caption shown under photo in lightbox..."
                      rows={2}
                      className="mt-1 w-full rounded-md border border-line bg-card p-2 text-caption"
                    />
                    {form.getFieldState('caption', form.formState).error && (
                      <p
                        id="edit-caption-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('caption', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="edit-category">Category</Label>
                    <>
                      <Controller
                        control={form.control}
                        name={'category'}
                        render={({ field }) => (
                          <ChoiceSelect
                            aria-invalid={Boolean(
                              form.getFieldState('category', form.formState)
                                .error,
                            )}
                            aria-describedby={
                              form.getFieldState('category', form.formState)
                                .error
                                ? 'edit-category-validation-error'
                                : undefined
                            }
                            id="edit-category"
                            className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                            name={field.name}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            value={String(editingImage.category ?? '')}
                            onValueChange={(next) =>
                              form.setValue(
                                'category',
                                GalleryCategoryEnum.parse(next),
                                { shouldDirty: true },
                              )
                            }
                            options={[
                              ...CATEGORIES.map((c) => ({
                                value: String(c),
                                label: c.charAt(0).toUpperCase() + c.slice(1),
                              })),
                            ]}
                          />
                        )}
                      />
                      {form.getFieldState('category', form.formState).error && (
                        <p
                          id="edit-category-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState('category', form.formState).error
                              ?.message
                          }
                        </p>
                      )}
                    </>
                  </div>

                  <div>
                    <Label htmlFor="edit-room-type">Room Type Tag</Label>
                    <>
                      <Controller
                        control={form.control}
                        name={'roomTypeId'}
                        render={({ field }) => (
                          <ChoiceSelect
                            aria-invalid={Boolean(
                              form.getFieldState('roomTypeId', form.formState)
                                .error,
                            )}
                            aria-describedby={
                              form.getFieldState('roomTypeId', form.formState)
                                .error
                                ? 'edit-room-type-validation-error'
                                : undefined
                            }
                            id="edit-room-type"
                            className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                            name={field.name}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            value={String(
                              (editingImage.roomTypeId || '') ?? '',
                            )}
                            onValueChange={(next) =>
                              form.setValue('roomTypeId', next || null, {
                                shouldDirty: true,
                              })
                            }
                            options={[
                              {
                                value: String(''),
                                label: 'None / Property Wide',
                              },
                              ...roomTypes.map((r) => ({
                                value: String(r.id),
                                label: r.name,
                              })),
                            ]}
                          />
                        )}
                      />
                      {form.getFieldState('roomTypeId', form.formState)
                        .error && (
                        <p
                          id="edit-room-type-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState('roomTypeId', form.formState)
                              .error?.message
                          }
                        </p>
                      )}
                    </>
                  </div>
                </div>

                <div>
                  <Label htmlFor="edit-facility">Facility Tag</Label>
                  <>
                    <Controller
                      control={form.control}
                      name={'facilityId'}
                      render={({ field }) => (
                        <ChoiceSelect
                          aria-invalid={Boolean(
                            form.getFieldState('facilityId', form.formState)
                              .error,
                          )}
                          aria-describedby={
                            form.getFieldState('facilityId', form.formState)
                              .error
                              ? 'edit-facility-validation-error'
                              : undefined
                          }
                          id="edit-facility"
                          className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                          name={field.name}
                          ref={field.ref}
                          onBlur={field.onBlur}
                          value={String((editingImage.facilityId || '') ?? '')}
                          onValueChange={(next) =>
                            form.setValue('facilityId', next || null, {
                              shouldDirty: true,
                            })
                          }
                          options={[
                            { value: String(''), label: 'None' },
                            ...facilitiesList.map((f) => ({
                              value: String(f.id),
                              label: f.name,
                            })),
                          ]}
                        />
                      )}
                    />
                    {form.getFieldState('facilityId', form.formState).error && (
                      <p
                        id="edit-facility-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('facilityId', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-line p-3">
                  <div>
                    <p className="font-semibold text-ink">
                      Publish in Public Gallery
                    </p>
                    <p className="text-caption text-muted-foreground">
                      Unpublished photos remain drafts and do not show on the
                      website.
                    </p>
                  </div>
                  <>
                    <Controller
                      control={form.control}
                      name="isActive"
                      render={({ field }) => (
                        <Switch
                          ref={field.ref}
                          onBlur={field.onBlur}
                          checked={editingImage.isActive}
                          onCheckedChange={(checked) =>
                            form.setValue('isActive', checked, {
                              shouldDirty: true,
                            })
                          }
                        />
                      )}
                    />
                    {form.getFieldState('isActive', form.formState).error && (
                      <p
                        id="page-isActive-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('isActive', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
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
                    className="h-8 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
                  >
                    Save Changes
                  </Button>
                </div>
              </fieldset>
            </form>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
