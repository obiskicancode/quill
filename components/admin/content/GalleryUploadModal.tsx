'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Image as ImageIcon, UploadCloud, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { useUploadGallery } from '@/hooks/services/admin/use-content';
import { GalleryUploadFormSchema } from '@/schemas/content-admin.schema';
import { MAX_GALLERY_BATCH_SIZE } from '@/types/content-admin.types';

interface GalleryUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: () => void;
  categories: string[];
  roomTypes: Array<{ id: string; name: string }>;
  facilities: Array<{ id: string; name: string }>;
}

interface QueuedFile {
  id: string;
  file: File;
  name: string;
  size: number;
  status: 'pending' | 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

export function GalleryUploadModal({
  isOpen,
  onClose,
  onUploaded,
  categories,
  roomTypes,
  facilities,
}: GalleryUploadModalProps) {
  const uploadGalleryMutation = useUploadGallery();

  const form = useForm<z.input<typeof GalleryUploadFormSchema>>({
    resolver: zodResolver(GalleryUploadFormSchema),
    defaultValues: {
      selectedCategory: 'other',
      selectedRoomType: '',
      selectedFacility: '',
    },
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);

  const isUploading =
    form.formState.isSubmitting || uploadGalleryMutation.isPending;

  if (!isOpen) return null;

  function handleFileSelection(e: React.ChangeEvent<HTMLInputElement>) {
    if (isUploading) return;
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (queuedFiles.length + files.length > MAX_GALLERY_BATCH_SIZE) {
      toast.add({
        title: 'Batch limit',
        description: `You can upload up to ${MAX_GALLERY_BATCH_SIZE} photos per batch.`,
        type: 'warning',
      });
      return;
    }

    const newQueued: QueuedFile[] = files.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      file,
      name: file.name,
      size: file.size,
      status: 'pending',
    }));

    setQueuedFiles((prev) => [...prev, ...newQueued]);
  }

  function removeFile(id: string) {
    setQueuedFiles((prev) => prev.filter((f) => f.id !== id));
  }

  async function submitUpload({
    selectedCategory,
    selectedRoomType,
    selectedFacility,
  }: z.output<typeof GalleryUploadFormSchema>) {
    if (!queuedFiles.length) return;

    const formData = new FormData();
    formData.append('category', selectedCategory);
    if (selectedRoomType) formData.append('roomTypeId', selectedRoomType);
    if (selectedFacility) formData.append('facilityId', selectedFacility);

    for (const item of queuedFiles) {
      formData.append('files', item.file);
    }

    try {
      const res = await uploadGalleryMutation.mutateAsync([formData]);

      const data = res;

      const result = data.data;
      const failed = result.errors;
      const failedById = new Map(
        failed.map((error) => [queuedFiles[error.fileIndex]?.id, error.error]),
      );
      setQueuedFiles((previous) =>
        previous
          .filter((item) => failedById.has(item.id))
          .map((item) => ({
            ...item,
            status: 'error',
            errorMessage: failedById.get(item.id),
          })),
      );
      if (result.totalUploaded > 0) onUploaded();
      toast.add({
        title: failed.length
          ? 'Some photos could not be uploaded'
          : 'Upload complete',
        description: `${result.totalUploaded} uploaded; ${result.totalFailed} failed.`,
        type: failed.length ? 'warning' : 'success',
      });
      if (!failed.length) onClose();
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.UPLOAD_ERROR,
        description:
          err instanceof Error ? err.message : ERROR_MESSAGES.UPLOAD_FAILED,
        type: 'error',
      });
    }
  }

  const handleStartUpload = form.handleSubmit(submitUpload);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isUploading) onClose();
      }}
    >
      <DialogContent size="xl" showCloseButton={false}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-primary/10 p-2 text-brand-ink">
              <UploadCloud className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-body font-semibold text-ink">
                Upload Gallery Photos
              </DialogTitle>
              <p className="text-caption text-muted-foreground">
                Upload up to 20 images (JPEG, PNG or WebP up to 10 MB each).
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close upload dialog"
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          >
            <X className="size-5" />
          </Button>
        </div>

        <form
          id="gallery-upload-form"
          noValidate
          onSubmit={handleStartUpload}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"
        >
          <fieldset disabled={isUploading} className="contents">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label className="text-caption">Category</Label>
                <>
                  <Controller
                    control={form.control}
                    name={'selectedCategory'}
                    render={({ field }) => (
                      <ChoiceSelect
                        id="GalleryUploadModal-selectedCategory"
                        aria-label="selectedCategory"
                        aria-invalid={Boolean(
                          form.getFieldState('selectedCategory', form.formState)
                            .error,
                        )}
                        aria-describedby={
                          form.getFieldState('selectedCategory', form.formState)
                            .error
                            ? 'GalleryUploadModal-selectedCategory-validation-error'
                            : undefined
                        }
                        className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={String(field.value ?? '')}
                        onValueChange={field.onChange}
                        options={[
                          ...categories.map((c) => ({
                            value: String(c),
                            label: c.charAt(0).toUpperCase() + c.slice(1),
                          })),
                        ]}
                      />
                    )}
                  />
                  {form.getFieldState('selectedCategory', form.formState)
                    .error && (
                    <p
                      id="GalleryUploadModal-selectedCategory-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('selectedCategory', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label className="text-caption">Tag Room Type (Optional)</Label>
                <>
                  <Controller
                    control={form.control}
                    name={'selectedRoomType'}
                    render={({ field }) => (
                      <ChoiceSelect
                        id="GalleryUploadModal-selectedRoomType"
                        aria-label="selectedRoomType"
                        aria-invalid={Boolean(
                          form.getFieldState('selectedRoomType', form.formState)
                            .error,
                        )}
                        aria-describedby={
                          form.getFieldState('selectedRoomType', form.formState)
                            .error
                            ? 'GalleryUploadModal-selectedRoomType-validation-error'
                            : undefined
                        }
                        className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={String(field.value ?? '')}
                        onValueChange={field.onChange}
                        options={[
                          { value: String(''), label: 'None / Property Wide' },
                          ...roomTypes.map((r) => ({
                            value: String(r.id),
                            label: r.name,
                          })),
                        ]}
                      />
                    )}
                  />
                  {form.getFieldState('selectedRoomType', form.formState)
                    .error && (
                    <p
                      id="GalleryUploadModal-selectedRoomType-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('selectedRoomType', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label className="text-caption">Tag Facility (Optional)</Label>
                <>
                  <Controller
                    control={form.control}
                    name={'selectedFacility'}
                    render={({ field }) => (
                      <ChoiceSelect
                        id="GalleryUploadModal-selectedFacility"
                        aria-label="selectedFacility"
                        aria-invalid={Boolean(
                          form.getFieldState('selectedFacility', form.formState)
                            .error,
                        )}
                        aria-describedby={
                          form.getFieldState('selectedFacility', form.formState)
                            .error
                            ? 'GalleryUploadModal-selectedFacility-validation-error'
                            : undefined
                        }
                        className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={String(field.value ?? '')}
                        onValueChange={field.onChange}
                        options={[
                          { value: String(''), label: 'None' },
                          ...facilities.map((f) => ({
                            value: String(f.id),
                            label: f.name,
                          })),
                        ]}
                      />
                    )}
                  />
                  {form.getFieldState('selectedFacility', form.formState)
                    .error && (
                    <p
                      id="GalleryUploadModal-selectedFacility-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('selectedFacility', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>

            <Label
              htmlFor="gallery-upload-files"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-muted/50 p-8 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-primary/40 hover:bg-muted"
            >
              <UploadCloud className="mb-2 size-8 text-brand/80" />
              <span className="text-caption font-semibold text-ink">
                Click to select files or drag and drop
              </span>
              <span className="mt-0.5 text-caption text-muted-foreground">
                JPEG, PNG, WebP up to 10 MB per photo (Responsive sizes,
                thumbnail & blur placeholder generated automatically)
              </span>
              <input
                ref={fileInputRef}
                id="gallery-upload-files"
                type="file"
                disabled={isUploading}
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelection}
                className="sr-only"
              />
            </Label>

            {queuedFiles.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-caption font-semibold text-ink">
                  <span>Selected Photos ({queuedFiles.length})</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    disabled={isUploading}
                    onClick={() => setQueuedFiles([])}
                    className="text-caption text-muted-foreground hover:text-destructive"
                  >
                    Clear all
                  </Button>
                </div>

                <div className="max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-card text-caption">
                  {queuedFiles.map((q) => (
                    <Attachment
                      key={q.id}
                      state={
                        q.errorMessage
                          ? 'error'
                          : isUploading
                            ? 'uploading'
                            : 'idle'
                      }
                      className="w-full flex-nowrap items-center border-0 bg-transparent p-2.5"
                    >
                      <AttachmentMedia className="size-8">
                        <ImageIcon aria-hidden />
                      </AttachmentMedia>
                      <AttachmentContent className="min-w-0 flex-1 p-0">
                        <AttachmentTitle>{q.name}</AttachmentTitle>
                        <AttachmentDescription>
                          {q.errorMessage ||
                            `${(q.size / (1024 * 1024)).toFixed(2)} MB`}
                        </AttachmentDescription>
                      </AttachmentContent>
                      <AttachmentActions>
                        <AttachmentAction
                          aria-label={`Remove ${q.name}`}
                          onClick={() => removeFile(q.id)}
                          disabled={isUploading}
                        >
                          <X aria-hidden />
                        </AttachmentAction>
                      </AttachmentActions>
                    </Attachment>
                  ))}
                </div>
              </div>
            )}

            <p className="text-caption text-muted-foreground">
              Note: New uploads start as drafts with category &quot;other&quot;
              and an empty alt text marker. Before publishing, you can add alt
              text and captions in the photo details sheet.
            </p>
          </fieldset>
        </form>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-muted/30 px-5 py-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isUploading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="gallery-upload-form"
            size="sm"
            disabled={isUploading || queuedFiles.length === 0}
            className="min-h-9 gap-1.5 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
          >
            {isUploading && <Spinner className="size-3.5 animate-spin" />}
            {isUploading
              ? 'Processing Photos...'
              : `Upload ${queuedFiles.length} Photo(s)`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
