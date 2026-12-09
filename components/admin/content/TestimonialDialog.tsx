/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Image from 'next/image';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, MessageSquare, Star, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useSaveTestimonial,
  useUploadGallery,
} from '@/hooks/services/admin/use-content';
import { TestimonialFormSchema } from '@/schemas/content-admin.schema';
import type {
  TestimonialAdminItem,
  TestimonialFormInput,
  TestimonialFormOutput,
} from '@/types/content-admin.types';

interface TestimonialDialogProps {
  testimonial: TestimonialAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
  roomTypes: Array<{ id: string; name: string }>;
}

export function TestimonialDialog({
  testimonial,
  isOpen,
  onClose,
  roomTypes,
}: TestimonialDialogProps) {
  const uploadGalleryMutation = useUploadGallery();
  const saveTestimonialMutation = useSaveTestimonial();

  const isEditing = Boolean(testimonial);

  const form = useForm<TestimonialFormInput, unknown, TestimonialFormOutput>({
    resolver: zodResolver(TestimonialFormSchema),
    defaultValues: {
      guestName: '',
      stayType: 'Weekend getaway',
      location: 'Lagos, Nigeria',
      quote: '',
      rating: 5,
      roomTypeId: '',
      isFeatured: false,
      isActive: true,
      imageUrl: '',
      imageAlt: '',
    },
  });
  const {
    register,
    control,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = form;
  const guestName = useWatch({ control, name: 'guestName' }) ?? '';

  const quote = useWatch({ control, name: 'quote' }) ?? '';
  const rating = useWatch({ control, name: 'rating' }) ?? 5;
  const setRating = (value: TestimonialFormInput['rating']) =>
    setValue('rating', value, { shouldDirty: true, shouldValidate: true });

  const imageUrl = useWatch({ control, name: 'imageUrl' }) ?? '';
  const setImageUrl = (value: TestimonialFormInput['imageUrl']) =>
    setValue('imageUrl', value, { shouldDirty: true, shouldValidate: true });
  const imageAlt = useWatch({ control, name: 'imageAlt' }) ?? '';
  const setImageAlt = (value: TestimonialFormInput['imageAlt']) =>
    setValue('imageAlt', value, { shouldDirty: true, shouldValidate: true });
  const isUploading = uploadGalleryMutation.isPending;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    reset(
      testimonial
        ? {
            sortOrder: testimonial.sortOrder,
            guestName: testimonial.guestName,
            stayType: testimonial.stayType || '',
            location: testimonial.location || '',
            quote: testimonial.quote,
            rating: testimonial.rating ?? 5,
            roomTypeId: testimonial.roomTypeId || '',
            isFeatured: testimonial.isFeatured,
            isActive: testimonial.isActive,
            imageUrl: testimonial.imageUrl || '',
            imageAlt: testimonial.imageAlt || '',
          }
        : {
            guestName: '',
            stayType: 'Weekend getaway',
            location: 'Lagos, Nigeria',
            quote: '',
            rating: 5,
            roomTypeId: '',
            isFeatured: false,
            isActive: true,
            imageUrl: '',
            imageAlt: '',
          },
    );
  }, [isOpen, testimonial, reset]);

  if (!isOpen) return null;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', 'other');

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
        if (!imageAlt) setImageAlt(`Photo of guest ${guestName || 'reviewer'}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : ERROR_MESSAGES.UPLOAD_FAILED,
      );
    }
  }

  async function handleSubmit(payload: TestimonialFormOutput) {
    if (isUploading) return;
    setError(null);

    try {
      await saveTestimonialMutation.mutateAsync([testimonial?.id, payload]);

      toast.add({
        title: 'Saved',
        description: isEditing
          ? 'Testimonial updated.'
          : 'Testimonial created.',
        type: 'success',
      });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.ERROR_SAVING_TESTIMONIAL,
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
      <DialogContent size="2xl" showCloseButton={false}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-primary/10 p-2 text-brand-ink">
              <MessageSquare className="size-4" />
            </div>
            <DialogTitle
              id="testimonial-dialog-title"
              className="text-body font-semibold text-ink"
            >
              {isEditing ? 'Edit Testimonial' : 'Add Guest Testimonial'}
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

            <div className="rounded-lg border-primary/20 bg-primary/5 p-3 text-caption text-ink">
              <p className="font-semibold">Privacy & Authenticity Reminder</p>
              <p className="mt-0.5 text-caption text-muted-foreground">
                Guest names and photos are personal data. Always confirm guest
                permission before publishing, and only publish genuine guest
                reviews.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="t-guest-name">Guest Display Name *</Label>
                <Input
                  id="t-guest-name"
                  aria-invalid={Boolean(errors.guestName)}
                  aria-describedby={
                    errors.guestName ? 'testimonial-guestName-error' : undefined
                  }
                  {...register('guestName')}
                  placeholder="Full name, initials, or Anonymous"
                  required
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.guestName && (
                  <p
                    id="testimonial-guestName-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.guestName.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="t-stay-type">Stay Type (Optional)</Label>
                <Input
                  id="t-stay-type"
                  aria-invalid={Boolean(errors.stayType)}
                  aria-describedby={
                    errors.stayType ? 'testimonial-stayType-error' : undefined
                  }
                  {...register('stayType')}
                  placeholder="e.g. Business trip, Weekend stay"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.stayType && (
                  <p
                    id="testimonial-stayType-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.stayType.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="t-location">Guest Location (Optional)</Label>
                <Input
                  id="t-location"
                  aria-invalid={Boolean(errors.location)}
                  aria-describedby={
                    errors.location ? 'testimonial-location-error' : undefined
                  }
                  {...register('location')}
                  placeholder="e.g. Abuja, Nigeria"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.location && (
                  <p
                    id="testimonial-location-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.location.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="t-room-type">Link Room Type (Optional)</Label>
                <>
                  <Controller
                    control={control}
                    name={'roomTypeId'}
                    render={({ field }) => (
                      <ChoiceSelect
                        aria-invalid={Boolean(
                          form.getFieldState('roomTypeId', form.formState)
                            .error,
                        )}
                        aria-describedby={
                          form.getFieldState('roomTypeId', form.formState).error
                            ? 't-room-type-validation-error'
                            : undefined
                        }
                        id="t-room-type"
                        className="mt-1 h-10 w-full rounded-md border border-line bg-card px-2.5 text-caption"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={String(field.value ?? '')}
                        onValueChange={field.onChange}
                        options={[
                          { value: String(''), label: 'General Hotel Review' },
                          ...roomTypes.map((r) => ({
                            value: String(r.id),
                            label: r.name,
                          })),
                        ]}
                      />
                    )}
                  />
                  {form.getFieldState('roomTypeId', form.formState).error && (
                    <p
                      id="t-room-type-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('roomTypeId', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="t-quote">Guest Quote / Comment *</Label>
                <span className="text-caption text-muted-foreground">
                  {quote.length}/600
                </span>
              </div>
              <Textarea
                id="t-quote"
                aria-invalid={Boolean(errors.quote)}
                aria-describedby={
                  errors.quote ? 'testimonial-quote-error' : undefined
                }
                {...register('quote')}
                maxLength={600}
                placeholder="What the guest wrote about their stay..."
                rows={3}
                required
                className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {errors.quote && (
                <p
                  id="testimonial-quote-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.quote.message}
                </p>
              )}
            </div>

            <div>
              <Label className="text-caption">Rating (Optional)</Label>
              <div className="mt-1 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Button
                    aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                    aria-pressed={rating === star}
                    variant="ghost"
                    size="sm"
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`size-5 ${
                        rating && rating >= star
                          ? 'fill-primary text-warning'
                          : 'text-muted-foreground/40'
                      }`}
                    />
                  </Button>
                ))}
                {rating && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setRating(null)}
                    className="ml-2 text-caption text-muted-foreground hover:text-ink"
                  >
                    Clear rating
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-card border border-line bg-muted/50 p-3">
              <Label className="text-caption font-semibold">
                Guest Photo (Optional)
              </Label>
              <div className="flex items-center gap-3">
                {imageUrl ? (
                  <div className="relative size-16 overflow-hidden rounded-full border border-line bg-muted">
                    <Image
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
                  <label className="flex size-16 cursor-pointer flex-col items-center justify-center rounded-full border border-dashed border-line bg-card text-muted-foreground hover:bg-muted hover:text-ink">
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
                    id="TestimonialDialog-imageAlt"
                    aria-label="imageAlt"
                    aria-invalid={Boolean(errors.imageAlt)}
                    aria-describedby={
                      errors.imageAlt ? 'testimonial-imageAlt-error' : undefined
                    }
                    {...register('imageAlt')}
                    placeholder="Alt text (e.g. Portrait of guest)"
                    disabled={!imageUrl}
                    className="h-9 text-caption"
                  />
                  {errors.imageAlt && (
                    <p
                      id="testimonial-imageAlt-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {errors.imageAlt.message}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-line p-3">
              <div>
                <p className="text-caption font-semibold text-ink">
                  Show in Home Carousel
                </p>
                <p className="text-caption text-muted-foreground">
                  Highlighted on the home page testimonial section (up to 6
                  allowed).
                </p>
              </div>
              <Controller
                control={control}
                name="isFeatured"
                render={({ field }) => (
                  <Switch
                    aria-label="isFeatured"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-line p-3">
              <div>
                <p className="text-caption font-semibold text-ink">Publish</p>
                <p className="text-caption text-muted-foreground">
                  Visible on public room and about pages.
                </p>
              </div>
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <Switch
                    aria-label="isActive"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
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
                    : 'Create Testimonial'}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
