/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ContentImagePicker } from '@/components/admin/content/ContentImagePicker';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useSaveAttraction,
  useUploadContentImage,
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
  const { uploadImage, isUploading } = useUploadContentImage();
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

  async function handleFileUpload(file: File) {
    setError(null);
    try {
      setImageUrl(await uploadImage(file, 'surroundings'));
      if (!imageAlt) setImageAlt(`View of ${name || 'nearby attraction'}`);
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
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Attraction' : 'Add Nearby Attraction'}
          </DialogTitle>
        </DialogHeader>

        <DialogBody
          className="space-y-4"
          render={
            <form
              id="attraction-form"
              noValidate
              onSubmit={form.handleSubmit(handleSubmit)}
            />
          }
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
                <ContentImagePicker
                  url={imageUrl}
                  alt={imageAlt || ''}
                  isUploading={isUploading}
                  onUpload={handleFileUpload}
                  onRemove={() => {
                    setImageUrl('');
                    setImageAlt('');
                  }}
                />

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
          </fieldset>
        </DialogBody>

        <DialogFooter>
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
            form="attraction-form"
            size="sm"
            disabled={isSubmitting || isUploading}
            className="min-h-9 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
          >
            {isSubmitting
              ? 'Saving...'
              : isEditing
                ? 'Save changes'
                : 'Create Attraction'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
