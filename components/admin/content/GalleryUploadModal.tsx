'use client';

import { Image as ImageIcon, Loader2, UploadCloud, X } from 'lucide-react';
import React, { useRef, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('other');
  const [selectedRoomType, setSelectedRoomType] = useState('');
  const [selectedFacility, setSelectedFacility] = useState('');
  const [isUploading, setIsUploading] = useState(false);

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

  async function handleStartUpload() {
    if (!queuedFiles.length) return;

    setIsUploading(true);

    const formData = new FormData();
    formData.append('category', selectedCategory);
    if (selectedRoomType) formData.append('roomTypeId', selectedRoomType);
    if (selectedFacility) formData.append('facilityId', selectedFacility);

    for (const item of queuedFiles) {
      formData.append('files', item.file);
    }

    try {
      const res = await adminService.uploadGallery(formData);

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
        title: 'Upload error',
        description: err instanceof Error ? err.message : 'Upload failed',
        type: 'error',
      });
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isUploading) onClose();
      }}
    >
      <DialogContent size="xl" showCloseButton={false}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-brand/10 p-2 text-brand">
              <UploadCloud className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-ink">
                Upload Gallery Photos
              </DialogTitle>
              <p className="text-xs text-muted-foreground">
                Upload up to 20 images (JPEG, PNG or WebP up to 10 MB each).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close upload dialog"
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* Metadata tagging */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label className="text-xs">Category</Label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-xs"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="text-xs">Tag Room Type (Optional)</Label>
              <select
                value={selectedRoomType}
                onChange={(e) => setSelectedRoomType(e.target.value)}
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

            <div>
              <Label className="text-xs">Tag Facility (Optional)</Label>
              <select
                value={selectedFacility}
                onChange={(e) => setSelectedFacility(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2.5 text-xs"
              >
                <option value="">None</option>
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Drag & drop upload area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-muted/50 p-8 text-center transition-colors hover:border-brand/40 hover:bg-muted"
          >
            <UploadCloud className="mb-2 size-8 text-brand/80" />
            <p className="text-xs font-semibold text-ink">
              Click to select files or drag and drop
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              JPEG, PNG, WebP up to 10 MB per photo (Responsive sizes, thumbnail
              & blur placeholder generated automatically)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              disabled={isUploading}
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileSelection}
              className="sr-only"
            />
          </div>

          {/* Queued files list */}
          {queuedFiles.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-ink">
                <span>Selected Photos ({queuedFiles.length})</span>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setQueuedFiles([])}
                  className="text-[11px] text-muted-foreground hover:text-destructive"
                >
                  Clear all
                </button>
              </div>

              <div className="max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-card text-xs">
                {queuedFiles.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between p-2.5"
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <ImageIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium text-ink">
                        {q.name}
                        {q.errorMessage && (
                          <span className="block text-destructive">
                            {q.errorMessage}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        ({(q.size / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFile(q.id)}
                      disabled={isUploading}
                      className="p-1 text-muted-foreground hover:text-destructive"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            Note: New uploads start as drafts with category &quot;other&quot;
            and an empty alt text marker. Before publishing, you can add alt
            text and captions in the photo details sheet.
          </p>
        </div>

        {/* Footer */}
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
            type="button"
            size="sm"
            onClick={handleStartUpload}
            disabled={isUploading || queuedFiles.length === 0}
            className="min-h-9 gap-1.5 bg-brand px-4 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
          >
            {isUploading && <Loader2 className="size-3.5 animate-spin" />}
            {isUploading
              ? 'Processing Photos...'
              : `Upload ${queuedFiles.length} Photo(s)`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
