/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import NextImage from 'next/image';
import { AlertCircle, MapPin, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import type { NearbyAttractionAdminItem } from '@/types/content-admin.types';

interface AttractionDialogProps {
  attraction: NearbyAttractionAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

export function AttractionDialog({
  attraction,
  isOpen,
  onClose,
  onSave,
}: AttractionDialogProps) {
  const isEditing = Boolean(attraction);

  const [name, setName] = useState('');
  const [distance, setDistance] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    if (attraction) {
      setName(attraction.name);
      setDistance(attraction.distance || '');
      setDescription(attraction.description || '');
      setImageUrl(attraction.imageUrl || '');
      setImageAlt(attraction.imageAlt || '');
    } else {
      setName('');
      setDistance('15 minutes by car');
      setDescription('');
      setImageUrl('');
      setImageAlt('');
    }
  }, [isOpen, attraction]);

  if (!isOpen) return null;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', 'surroundings');

    try {
      const res = await adminService.uploadGallery(formData);

      const data = res;

      const uploaded = data.data?.uploaded?.[0];
      if (!uploaded)
        throw new Error(
          data.data?.errors?.[0]?.error || 'Image upload failed.',
        );
      if (uploaded) {
        setImageUrl(uploaded.imageUrl);
        if (!imageAlt) setImageAlt(`View of ${name || 'nearby attraction'}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    setIsSubmitting(true);

    const payload = {
      name,
      distance: distance || null,
      isActive: attraction?.isActive ?? true,
      description: description || null,
      imageUrl: imageUrl || null,
      imageAlt: imageAlt || null,
    };

    try {
      await adminService.saveAttraction(attraction?.id, payload);

      toast.add({
        title: 'Saved',
        description: isEditing ? 'Attraction updated.' : 'Attraction added.',
        type: 'success',
      });

      onSave();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error saving attraction.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !(isSubmitting || isUploading)) onClose();
      }}
    >
      <DialogContent size="xl" showCloseButton={false}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-brand/10 p-2 text-brand">
              <MapPin className="size-4" />
            </div>
            <DialogTitle
              id="attraction-dialog-title"
              className="text-base font-semibold text-ink"
            >
              {isEditing ? 'Edit Attraction' : 'Add Nearby Attraction'}
            </DialogTitle>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"
        >
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="attraction-name">Attraction Name *</Label>
              <Input
                id="attraction-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Lekki Conservation Centre"
                required
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="attraction-distance">Distance Note</Label>
              <Input
                id="attraction-distance"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
                placeholder="e.g. 10 minutes by car"
                className="mt-1 min-h-10 text-xs"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="attraction-desc">
                Description (Up to 1,000 characters)
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {description.length}/1,000
              </span>
            </div>
            <textarea
              id="attraction-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 1000))}
              placeholder="What to see, activities, canopy walkway, wildlife..."
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          {/* Photo */}
          <div className="space-y-2 rounded-card border border-line bg-muted/50 p-3">
            <Label className="text-xs font-semibold">
              Attraction Photo (Optional)
            </Label>
            <div className="flex items-center gap-3">
              {imageUrl ? (
                <div className="relative size-16 overflow-hidden rounded-md border border-line bg-muted">
                  <NextImage
                    unoptimized
                    width={640}
                    height={480}
                    src={imageUrl}
                    alt={imageAlt}
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setImageAlt('');
                    }}
                    className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity hover:opacity-100"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <label className="flex size-16 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-line bg-card text-muted-foreground hover:bg-muted hover:text-ink">
                  <Upload className="mb-0.5 size-4" />
                  <span className="text-[9px]">
                    {isUploading ? '...' : 'Upload'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    disabled={isUploading}
                    className="sr-only"
                  />
                </label>
              )}

              <div className="flex-1">
                <Input
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Alt text (e.g. Canopy walk at Lekki)"
                  disabled={!imageUrl}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="min-h-9 bg-brand px-4 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
            >
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Attraction'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
