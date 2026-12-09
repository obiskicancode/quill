/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import NextImage from 'next/image';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, AlertTriangle, Sparkles, Upload, X } from 'lucide-react';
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
  useSaveFacility,
  useUploadGallery,
} from '@/hooks/services/admin/use-content';
import { slugify } from '@/lib/content/slug';
import {
  FacilityFormSchema,
  FacilitySchema,
} from '@/schemas/content-admin.schema';
import type {
  FacilityAdminItem,
  FacilityFormInput,
  FacilityFormOutput,
} from '@/types/content-admin.types';

interface FacilityDialogProps {
  facility: FacilityAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
}

const ENQUIRY_TOPICS = [
  { value: 'none', label: 'None' },
  { value: 'general', label: 'General Enquiry' },
  { value: 'group_booking', label: 'Group Booking' },
  { value: 'event_conference', label: 'Event or Conference' },
  { value: 'corporate_account', label: 'Corporate Account' },
];

export function FacilityDialog({
  facility,
  isOpen,
  onClose,
}: FacilityDialogProps) {
  const uploadGalleryMutation = useUploadGallery();
  const saveFacilityMutation = useSaveFacility();

  const isEditing = Boolean(facility);

  const form = useForm<FacilityFormInput, unknown, FacilityFormOutput>({
    resolver: zodResolver(FacilityFormSchema),
    defaultValues: {
      name: '',
      slug: '',
      confirmSlugChange: false,
      description: '',
      openingHours: 'Open daily 24/7',
      pricing: 'free',
      priceNote: '',
      capacity: '',
      ctaLabel: '',
      ctaTopic: 'none',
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
  const setName = (value: FacilityFormInput['name']) =>
    setValue('name', value, { shouldDirty: true, shouldValidate: true });
  const slug = useWatch({ control, name: 'slug' }) ?? '';
  const setSlug = (value: FacilityFormInput['slug']) =>
    setValue('slug', value, { shouldDirty: true, shouldValidate: true });
  const confirmSlugChange =
    useWatch({ control, name: 'confirmSlugChange' }) ?? false;
  const setConfirmSlugChange = (
    value: FacilityFormInput['confirmSlugChange'],
  ) =>
    setValue('confirmSlugChange', value, {
      shouldDirty: true,
      shouldValidate: true,
    });
  const description = useWatch({ control, name: 'description' }) ?? '';

  const pricing = useWatch({ control, name: 'pricing' }) ?? 'free';
  const setPricing = (value: FacilityFormInput['pricing']) =>
    setValue('pricing', value, { shouldDirty: true, shouldValidate: true });

  const imageUrl = useWatch({ control, name: 'imageUrl' }) ?? '';
  const setImageUrl = (value: FacilityFormInput['imageUrl']) =>
    setValue('imageUrl', value, { shouldDirty: true, shouldValidate: true });
  const imageAlt = useWatch({ control, name: 'imageAlt' }) ?? '';
  const setImageAlt = (value: FacilityFormInput['imageAlt']) =>
    setValue('imageAlt', value, { shouldDirty: true, shouldValidate: true });
  const isActive = useWatch({ control, name: 'isActive' }) ?? true;
  const isUploading = uploadGalleryMutation.isPending;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    reset(
      facility
        ? {
            sortOrder: facility.sortOrder,
            name: facility.name,
            slug: facility.slug,
            confirmSlugChange: false,
            description: facility.description || '',
            openingHours: facility.openingHours || '',
            pricing: facility.pricing || 'free',
            priceNote: facility.priceNote || '',
            capacity: facility.capacity || '',
            ctaLabel: facility.ctaLabel || '',
            ctaTopic:
              FacilitySchema.shape.ctaTopic.parse(
                facility.ctaTopic || 'none',
              ) || 'none',
            imageUrl: facility.imageUrl || '',
            imageAlt: facility.imageAlt || '',
            isActive: facility.isActive,
          }
        : {
            name: '',
            slug: '',
            confirmSlugChange: false,
            description: '',
            openingHours: 'Open daily 24/7',
            pricing: 'free',
            priceNote: '',
            capacity: '',
            ctaLabel: '',
            ctaTopic: 'none',
            imageUrl: '',
            imageAlt: '',
            isActive: true,
          },
    );
  }, [isOpen, facility, reset]);

  if (!isOpen) return null;

  function handleNameChange(val: string) {
    setName(val);
    if (!isEditing) {
      setSlug(slugify(val));
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', 'facilities');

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
        if (!imageAlt)
          setImageAlt(name ? `${name} at Quill Apartments` : 'Facility image');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : ERROR_MESSAGES.UPLOAD_FAILED,
      );
    }
  }

  async function handleSubmit(payload: FacilityFormOutput) {
    if (isUploading) return;
    setError(null);

    try {
      await saveFacilityMutation.mutateAsync([facility?.id, payload]);

      toast.add({
        title: 'Saved',
        description: isEditing ? 'Facility updated.' : 'Facility created.',
        type: 'success',
      });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.ERROR_SAVING_FACILITY,
      );
    }
  }

  const isSlugLocked =
    isEditing && facility?.isActive && slug !== facility?.slug;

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
              <Sparkles className="size-4" />
            </div>
            <DialogTitle
              id="facility-modal-title"
              className="text-body font-semibold text-ink"
            >
              {isEditing
                ? `Edit Facility: ${facility?.name}`
                : 'Add New Facility'}
            </DialogTitle>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
            aria-label="Close dialog"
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

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="facility-name">Facility Name *</Label>
                <>
                  <Input
                    {...form.register('name')}
                    aria-invalid={Boolean(
                      form.getFieldState('name', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('name', form.formState).error
                        ? 'facility-name-validation-error'
                        : undefined
                    }
                    id="facility-name"
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Infinity Swimming Pool"
                    required
                    className="mt-1 min-h-10"
                  />
                  {form.getFieldState('name', form.formState).error && (
                    <p
                      id="facility-name-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('name', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="facility-slug">URL Slug</Label>
                <>
                  <Input
                    {...form.register('slug')}
                    aria-invalid={Boolean(
                      form.getFieldState('slug', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('slug', form.formState).error
                        ? 'facility-slug-validation-error'
                        : undefined
                    }
                    id="facility-slug"
                    value={slug}
                    onChange={(e) => setSlug(slugify(e.target.value))}
                    placeholder="e.g. infinity-swimming-pool"
                    className="mt-1 min-h-10 font-mono text-caption"
                  />
                  {form.getFieldState('slug', form.formState).error && (
                    <p
                      id="facility-slug-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('slug', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>

            {isSlugLocked && (
              <div className="flex items-start gap-2 rounded-md border-warning/20 bg-warning/10 p-3 text-caption text-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Published Facility URL Change Warning
                  </p>
                  <p className="mt-0.5 text-caption">
                    This facility is already published. Changing its URL may
                    break existing links.
                  </p>
                  <label className="mt-2 flex cursor-pointer items-center gap-2 font-semibold">
                    <>
                      <input
                        {...form.register('confirmSlugChange')}
                        id="FacilityDialog-confirmSlugChange"
                        aria-label="confirmSlugChange"
                        aria-invalid={Boolean(
                          form.getFieldState(
                            'confirmSlugChange',
                            form.formState,
                          ).error,
                        )}
                        aria-describedby={
                          form.getFieldState(
                            'confirmSlugChange',
                            form.formState,
                          ).error
                            ? 'FacilityDialog-confirmSlugChange-validation-error'
                            : undefined
                        }
                        type="checkbox"
                        checked={confirmSlugChange}
                        onChange={(e) => setConfirmSlugChange(e.target.checked)}
                        className="rounded-control text-brand-ink"
                      />
                      {form.getFieldState('confirmSlugChange', form.formState)
                        .error && (
                        <p
                          id="FacilityDialog-confirmSlugChange-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState(
                              'confirmSlugChange',
                              form.formState,
                            ).error?.message
                          }
                        </p>
                      )}
                    </>
                    <span>Confirm changing the URL slug</span>
                  </label>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="facility-desc">
                  Description (Plain text with line breaks)
                </Label>
                <span className="text-caption text-muted-foreground">
                  {description.length}/1,000
                </span>
              </div>
              <Textarea
                id="facility-desc"
                aria-invalid={Boolean(errors.description)}
                aria-describedby={
                  errors.description ? 'facility-description-error' : undefined
                }
                {...register('description')}
                maxLength={1000}
                placeholder="Describe the facility, features, and guest guidelines..."
                rows={3}
                className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {errors.description && (
                <p
                  id="facility-description-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.description.message}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="facility-hours">Opening Hours</Label>
                <Input
                  id="facility-hours"
                  aria-invalid={Boolean(errors.openingHours)}
                  aria-describedby={
                    errors.openingHours
                      ? 'facility-openingHours-error'
                      : undefined
                  }
                  {...register('openingHours')}
                  placeholder="e.g. 7:00 AM – 10:00 PM"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.openingHours && (
                  <p
                    id="facility-openingHours-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.openingHours.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="facility-capacity">Capacity Note</Label>
                <Input
                  id="facility-capacity"
                  aria-invalid={Boolean(errors.capacity)}
                  aria-describedby={
                    errors.capacity ? 'facility-capacity-error' : undefined
                  }
                  {...register('capacity')}
                  placeholder="e.g. Up to 80 guests"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.capacity && (
                  <p
                    id="facility-capacity-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.capacity.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="facility-pricing">Access Pricing</Label>
                <>
                  <Controller
                    control={form.control}
                    name={'pricing'}
                    render={({ field }) => (
                      <ChoiceSelect
                        aria-invalid={Boolean(
                          form.getFieldState('pricing', form.formState).error,
                        )}
                        aria-describedby={
                          form.getFieldState('pricing', form.formState).error
                            ? 'facility-pricing-validation-error'
                            : undefined
                        }
                        id="facility-pricing"
                        className="mt-1 h-10 w-full rounded-md border border-line bg-card px-3 text-caption"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={String(pricing ?? '')}
                        onValueChange={(next) =>
                          setPricing(next as 'free' | 'paid' | 'custom')
                        }
                        options={[
                          {
                            value: String('free'),
                            label: 'Complimentary / Free for guests',
                          },
                          {
                            value: String('paid'),
                            label: 'Paid / Additional Charge',
                          },
                          {
                            value: String('custom'),
                            label: 'Custom / Inquire at Desk',
                          },
                        ]}
                      />
                    )}
                  />
                  {form.getFieldState('pricing', form.formState).error && (
                    <p
                      id="facility-pricing-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('pricing', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>

            {pricing !== 'free' && (
              <div>
                <Label htmlFor="facility-price-note">Price Note</Label>
                <Input
                  id="facility-price-note"
                  aria-invalid={Boolean(errors.priceNote)}
                  aria-describedby={
                    errors.priceNote ? 'facility-priceNote-error' : undefined
                  }
                  {...register('priceNote')}
                  placeholder="e.g. ₦15,000 per hour or Included with executive suites"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.priceNote && (
                  <p
                    id="facility-priceNote-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.priceNote.message}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="facility-cta-label">
                  Call-To-Action Button Label (Optional)
                </Label>
                <Input
                  id="facility-cta-label"
                  aria-invalid={Boolean(errors.ctaLabel)}
                  aria-describedby={
                    errors.ctaLabel ? 'facility-ctaLabel-error' : undefined
                  }
                  {...register('ctaLabel')}
                  placeholder="e.g. Book Conference Room"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.ctaLabel && (
                  <p
                    id="facility-ctaLabel-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.ctaLabel.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="facility-cta-topic">Enquiry Form Topic</Label>
                <>
                  <Controller
                    control={control}
                    name={'ctaTopic'}
                    render={({ field }) => (
                      <ChoiceSelect
                        aria-invalid={Boolean(
                          form.getFieldState('ctaTopic', form.formState).error,
                        )}
                        aria-describedby={
                          form.getFieldState('ctaTopic', form.formState).error
                            ? 'facility-cta-topic-validation-error'
                            : undefined
                        }
                        id="facility-cta-topic"
                        className="mt-1 h-10 w-full rounded-md border border-line bg-card px-3 text-caption"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={String(field.value ?? '')}
                        onValueChange={field.onChange}
                        options={[
                          ...ENQUIRY_TOPICS.map((t) => ({
                            value: String(t.value),
                            label: t.label,
                          })),
                        ]}
                      />
                    )}
                  />
                  {form.getFieldState('ctaTopic', form.formState).error && (
                    <p
                      id="facility-cta-topic-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('ctaTopic', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>

            <div className="space-y-3 rounded-card border border-line bg-muted/50 p-4">
              <Label className="text-caption font-semibold">
                Facility Photo & Alt Text
              </Label>
              <div className="flex flex-wrap items-center gap-4">
                {imageUrl ? (
                  <div className="relative size-20 overflow-hidden rounded-md border border-line bg-muted">
                    <NextImage
                      unoptimized
                      width={640}
                      height={480}
                      src={imageUrl}
                      alt={imageAlt || 'Facility'}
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
                      className="absolute top-1 right-1 rounded-full bg-black/60 p-0.5 text-white hover:bg-black"
                    >
                      <X className="size-3" />
                    </Button>
                  </div>
                ) : (
                  <label className="flex size-20 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-line bg-card text-muted-foreground hover:bg-muted hover:text-ink">
                    <Upload className="mb-1 size-5" />
                    <span className="text-caption">
                      {isUploading ? 'Uploading...' : 'Upload'}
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

                <div className="min-w-[200px] flex-1">
                  <Label htmlFor="facility-alt" className="text-caption">
                    Alt Text{' '}
                    {isActive && imageUrl && (
                      <span className="text-destructive">*</span>
                    )}
                  </Label>
                  <Input
                    id="facility-alt"
                    aria-invalid={Boolean(errors.imageAlt)}
                    aria-describedby={
                      errors.imageAlt ? 'facility-imageAlt-error' : undefined
                    }
                    {...register('imageAlt')}
                    placeholder="Describe the photo for screen readers (required before publishing)"
                    className="mt-1 min-h-10 text-caption"
                  />
                  {errors.imageAlt && (
                    <p
                      id="facility-imageAlt-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {errors.imageAlt.message}
                    </p>
                  )}
                  <p className="mt-1 text-caption text-muted-foreground">
                    Write a concise description (e.g. &quot;Heated outdoor
                    infinity swimming pool illuminated at dusk&quot;).
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-line p-3">
              <div>
                <p className="text-caption font-semibold text-ink">
                  Publish on Public Website
                </p>
                <p className="text-caption text-muted-foreground">
                  Published facilities appear on the public Amenities &
                  Facilities page immediately.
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
                disabled={isSubmitting || (isSlugLocked && !confirmSlugChange)}
                className="min-h-9 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
              >
                {isSubmitting
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Facility'}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
