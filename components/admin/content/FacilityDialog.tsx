/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import NextImage from 'next/image';
import { AlertCircle, AlertTriangle, Sparkles, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { slugify } from '@/lib/content/slug';
import { FacilitySchema } from '@/schemas/content-admin.schema';
import type { FacilityAdminItem } from '@/types/content-admin.types';

interface FacilityDialogProps {
  facility: FacilityAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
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
  onSave,
}: FacilityDialogProps) {
  const isEditing = Boolean(facility);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [confirmSlugChange, setConfirmSlugChange] = useState(false);
  const [description, setDescription] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [pricing, setPricing] = useState<'free' | 'paid' | 'custom'>('free');
  const [priceNote, setPriceNote] = useState('');
  const [capacity, setCapacity] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaTopic, setCtaTopic] = useState('none');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    if (facility) {
      setName(facility.name);
      setSlug(facility.slug);
      setConfirmSlugChange(false);
      setDescription(facility.description || '');
      setOpeningHours(facility.openingHours || '');
      setPricing(facility.pricing || 'free');
      setPriceNote(facility.priceNote || '');
      setCapacity(facility.capacity || '');
      setCtaLabel(facility.ctaLabel || '');
      setCtaTopic(facility.ctaTopic || 'none');
      setImageUrl(facility.imageUrl || '');
      setImageAlt(facility.imageAlt || '');
      setIsActive(facility.isActive);
    } else {
      setName('');
      setSlug('');
      setConfirmSlugChange(false);
      setDescription('');
      setOpeningHours('Open daily 24/7');
      setPricing('free');
      setPriceNote('');
      setCapacity('');
      setCtaLabel('');
      setCtaTopic('none');
      setImageUrl('');
      setImageAlt('');
      setIsActive(true);
    }
  }, [isOpen, facility]);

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

    setIsUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', 'facilities');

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
        if (!imageAlt)
          setImageAlt(name ? `${name} at Dela Hotel` : 'Facility image');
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

    if (isActive && imageUrl && (!imageAlt || imageAlt.trim() === '')) {
      setError(
        'Alt text is required before publishing a facility with an image.',
      );
      return;
    }

    setIsSubmitting(true);

    const payload = {
      name,
      slug: slug || undefined,
      confirmSlugChange,
      description: description || null,
      openingHours: openingHours || null,
      pricing,
      priceNote: pricing !== 'free' ? priceNote : null,
      capacity: capacity || null,
      ctaLabel: ctaLabel || null,
      ctaTopic: ctaTopic !== 'none' ? ctaTopic : null,
      imageUrl: imageUrl || null,
      imageAlt: imageAlt || null,
      isActive,
    };

    try {
      await adminService.saveFacility(
        facility?.id,
        FacilitySchema.parse(payload),
      );

      toast.add({
        title: 'Saved',
        description: isEditing ? 'Facility updated.' : 'Facility created.',
        type: 'success',
      });

      onSave();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error saving facility.');
    } finally {
      setIsSubmitting(false);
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
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-brand/10 p-2 text-brand">
              <Sparkles className="size-4" />
            </div>
            <DialogTitle
              id="facility-modal-title"
              className="text-base font-semibold text-ink"
            >
              {isEditing
                ? `Edit Facility: ${facility?.name}`
                : 'Add New Facility'}
            </DialogTitle>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
            aria-label="Close dialog"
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="facility-name">Facility Name *</Label>
              <Input
                id="facility-name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Infinity Swimming Pool"
                required
                className="mt-1 min-h-10"
              />
            </div>

            <div>
              <Label htmlFor="facility-slug">URL Slug</Label>
              <Input
                id="facility-slug"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                placeholder="e.g. infinity-swimming-pool"
                className="mt-1 min-h-10 font-mono text-xs"
              />
            </div>
          </div>

          {isSlugLocked && (
            <div className="flex items-start gap-2 rounded-md border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Published Facility URL Change Warning
                </p>
                <p className="mt-0.5 text-[11px]">
                  This facility is already published. Changing its URL may break
                  existing links.
                </p>
                <label className="mt-2 flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={confirmSlugChange}
                    onChange={(e) => setConfirmSlugChange(e.target.checked)}
                    className="rounded text-brand"
                  />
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
              <span className="text-[11px] text-muted-foreground">
                {description.length}/1,000
              </span>
            </div>
            <textarea
              id="facility-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 1000))}
              placeholder="Describe the facility, features, and guest guidelines..."
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="facility-hours">Opening Hours</Label>
              <Input
                id="facility-hours"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                placeholder="e.g. 7:00 AM – 10:00 PM"
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="facility-capacity">Capacity Note</Label>
              <Input
                id="facility-capacity"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="e.g. Up to 80 guests"
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="facility-pricing">Access Pricing</Label>
              <select
                id="facility-pricing"
                value={pricing}
                onChange={(e) =>
                  setPricing(e.target.value as 'free' | 'paid' | 'custom')
                }
                className="mt-1 h-10 w-full rounded-md border border-line bg-card px-3 text-xs"
              >
                <option value="free">Complimentary / Free for guests</option>
                <option value="paid">Paid / Additional Charge</option>
                <option value="custom">Custom / Inquire at Desk</option>
              </select>
            </div>
          </div>

          {pricing !== 'free' && (
            <div>
              <Label htmlFor="facility-price-note">Price Note</Label>
              <Input
                id="facility-price-note"
                value={priceNote}
                onChange={(e) => setPriceNote(e.target.value)}
                placeholder="e.g. ₦15,000 per hour or Included with executive suites"
                className="mt-1 min-h-10 text-xs"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="facility-cta-label">
                Call-To-Action Button Label (Optional)
              </Label>
              <Input
                id="facility-cta-label"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="e.g. Book Conference Room"
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="facility-cta-topic">Enquiry Form Topic</Label>
              <select
                id="facility-cta-topic"
                value={ctaTopic}
                onChange={(e) => setCtaTopic(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-line bg-card px-3 text-xs"
              >
                {ENQUIRY_TOPICS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Photo & Alt Text */}
          <div className="space-y-3 rounded-card border border-line bg-muted/50 p-4">
            <Label className="text-xs font-semibold">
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
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setImageAlt('');
                    }}
                    className="absolute top-1 right-1 rounded-full bg-black/60 p-0.5 text-white hover:bg-black"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ) : (
                <label className="flex size-20 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-line bg-card text-muted-foreground hover:bg-muted hover:text-ink">
                  <Upload className="mb-1 size-5" />
                  <span className="text-[10px]">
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
                <Label htmlFor="facility-alt" className="text-xs">
                  Alt Text{' '}
                  {isActive && imageUrl && (
                    <span className="text-destructive">*</span>
                  )}
                </Label>
                <Input
                  id="facility-alt"
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Describe the photo for screen readers (required before publishing)"
                  className="mt-1 min-h-10 text-xs"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Write a concise description (e.g. &quot;Heated outdoor
                  infinity swimming pool illuminated at dusk&quot;).
                </p>
              </div>
            </div>
          </div>

          {/* Published Toggle */}
          <div className="flex items-center justify-between rounded-lg border border-line p-3">
            <div>
              <p className="text-xs font-semibold text-ink">
                Publish on Public Website
              </p>
              <p className="text-[11px] text-muted-foreground">
                Published facilities appear on the public Amenities & Facilities
                page immediately.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          {/* Footer Action Buttons */}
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
              disabled={isSubmitting || (isSlugLocked && !confirmSlugChange)}
              className="min-h-9 bg-brand px-4 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
            >
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Facility'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
