/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import NextImage from 'next/image';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, MapPin, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useSaveAttraction,
  useUploadGallery,
} from '@/hooks/services/admin/use-content';
import { AttractionFormSchema } from '@/schemas/content-admin.schema';
import type {
  AttractionFormInput,
  AttractionFormOutput,
  NearbyAttractionAdminItem,
} from '@/types/content-admin.types';

interface AttractionDialogProps {
  attraction: NearbyAttractionAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export function AttractionDialog({
  attraction,
  isOpen,
  onClose,
}: AttractionDialogProps) {
  const uploadGalleryMutation = useUploadGallery();
  const saveAttractionMutation = useSaveAttraction();

  const isEditing = Boolean(attraction);

  const form = useForm<AttractionFormInput, unknown, AttractionFormOutput>({
    resolver: zodResolver(AttractionFormSchema),
    defaultValues: {
      name: '',
      distance: '15 minutes by car',
      description: '',
      imageUrl: '',
      imageAlt: '',
      isActive: true,
    },
  });
  const {
    register,
    control,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = form;
  const name = useWatch({ control, name: 'name' }) ?? '';

  const description = useWatch({ control, name: 'description' }) ?? '';
  const imageUrl = useWatch({ control, name: 'imageUrl' }) ?? '';
  const setImageUrl = (value: AttractionFormInput['imageUrl']) =>
    setValue('imageUrl', value, { shouldDirty: true, shouldValidate: true });
  const imageAlt = useWatch({ control, name: 'imageAlt' }) ?? '';
  const setImageAlt = (value: AttractionFormInput['imageAlt']) =>
    setValue('imageAlt', value, { shouldDirty: true, shouldValidate: true });

  const isUploading = uploadGalleryMutation.isPending;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    reset(
      attraction
        ? {
            sortOrder: attraction.sortOrder,
            isActive: attraction.isActive,
            name: attraction.name,
            distance: attraction.distance || '',
            description: attraction.description || '',
            imageUrl: attraction.imageUrl || '',
            imageAlt: attraction.imageAlt || '',
          }
        : {
            name: '',
            distance: '15 minutes by car',
            description: '',
            imageUrl: '',
            imageAlt: '',
            isActive: true,
          },
    );
  }, [isOpen, attraction, reset]);

  if (!isOpen) return null;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', 'surroundings');

    try {
      const res = await uploadGalleryMutation.mutateAsync([formData]);

      const data = res;

      const uploaded = data.data?.uploaded?.[0];
      if (!uploaded)
        throw new Error(
          data.data?.errors?.[0]?.error || ERROR_MESSAGES.IMAGE_UPLOAD_FAILED,
        );
      if (uploaded) {
        setImageUrl(uploaded.imageUrl);
        if (!imageAlt) setImageAlt(`View of ${name || 'nearby attraction'}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : ERROR_MESSAGES.UPLOAD_FAILED,
      );
    }
  }

  async function handleSubmit(payload: AttractionFormOutput) {
    if (isUploading) return;
    setError(null);

    try {
      await saveAttractionMutation.mutateAsync([attraction?.id, payload]);

      toast.add({
        title: 'Saved',
        description: isEditing ? 'Attraction updated.' : 'Attraction added.',
        type: 'success',
      });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.ERROR_SAVING_ATTRACTION,
      );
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
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-primary/10 p-2 text-brand-ink">
              <MapPin className="size-4" />
            </div>
            <DialogTitle
              id="attraction-dialog-title"
              className="text-body font-semibold text-ink"
            >
              {isEditing ? 'Edit Attraction' : 'Add Nearby Attraction'}
            </DialogTitle>
          </div>
          <Button
            aria-label="Close dialog"
            variant="ghost"
            size="sm"
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          >
            <X className="size-5" />
          </Button>
        </div>

        <form
          noValidate
          onSubmit={form.handleSubmit(handleSubmit)}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"
        >
          <fieldset disabled={isSubmitting} className="contents">
            {Object.entries(errors)
              .filter(
                ([key]) =>
                  ![
                    'name',
                    'guestName',
                    'description',
                    'bio',
                    'quote',
                    'imageAlt',
                  ].includes(key),
              )
              .map(([key, error]) => (
                <p
                  key={key}
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {key}: {error?.message}
                </p>
              ))}
            {error && (
              <Alert variant="destructive" size="sm">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </Alert>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="attraction-name">Attraction Name *</Label>
                <Input
                  id="attraction-name"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? 'attraction-name-error' : undefined
                  }
                  {...register('name')}
                  placeholder="e.g. Lekki Conservation Centre"
                  required
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.name && (
                  <p
                    id="attraction-name-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="attraction-distance">Distance Note</Label>
                <Input
                  id="attraction-distance"
                  aria-invalid={Boolean(errors.distance)}
                  aria-describedby={
                    errors.distance ? 'attraction-distance-error' : undefined
                  }
                  {...register('distance')}
                  placeholder="e.g. 10 minutes by car"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.distance && (
                  <p
                    id="attraction-distance-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.distance.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="attraction-desc">
                  Description (Up to 1,000 characters)
                </Label>
                <span className="text-caption text-muted-foreground">
                  {description.length}/1,000
                </span>
              </div>
              <Textarea
                id="attraction-desc"
                aria-invalid={Boolean(errors.description)}
                aria-describedby={
                  errors.description
                    ? 'attraction-description-error'
                    : undefined
                }
                {...register('description')}
                maxLength={1000}
                placeholder="What to see, activities, canopy walkway, wildlife..."
                rows={3}
                className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {errors.description && (
                <p
                  id="attraction-description-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.description.message}
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-card border border-line bg-muted/50 p-3">
              <Label className="text-caption font-semibold">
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
                      alt={imageAlt || ''}
                      className="size-full object-cover"
                    />
                    <Button
                      aria-label="Remove photo"
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={() => {
                        setImageUrl('');
                        setImageAlt('');
                      }}
                      className="absolute inset-0 flex h-auto items-center justify-center bg-black/40 whitespace-normal text-white opacity-0 transition-opacity hover:opacity-100"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ) : (
                  <label className="flex size-16 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-line bg-card text-muted-foreground hover:bg-muted hover:text-ink">
                    <Upload className="mb-0.5 size-4" />
                    <span className="text-caption">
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
                    id="AttractionDialog-imageAlt"
                    aria-label="imageAlt"
                    aria-invalid={Boolean(errors.imageAlt)}
                    aria-describedby={
                      errors.imageAlt ? 'attraction-imageAlt-error' : undefined
                    }
                    {...register('imageAlt')}
                    placeholder="Alt text (e.g. Canopy walk at Lekki)"
                    disabled={!imageUrl}
                    className="h-9 text-caption"
                  />
                  {errors.imageAlt && (
                    <p
                      id="attraction-imageAlt-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {errors.imageAlt.message}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting || isUploading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting || isUploading}
                className="min-h-9 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
              >
                {isSubmitting
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Attraction'}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
