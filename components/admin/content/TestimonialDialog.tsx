/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Image from 'next/image';
import { AlertCircle, MessageSquare, Star, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import type { TestimonialAdminItem } from '@/types/content-admin.types';

interface TestimonialDialogProps {
  testimonial: TestimonialAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  roomTypes: Array<{ id: string; name: string }>;
}

export function TestimonialDialog({
  testimonial,
  isOpen,
  onClose,
  onSave,
  roomTypes,
}: TestimonialDialogProps) {
  const isEditing = Boolean(testimonial);

  const [guestName, setGuestName] = useState('');
  const [stayType, setStayType] = useState('');
  const [location, setLocation] = useState('');
  const [quote, setQuote] = useState('');
  const [rating, setRating] = useState<number | null>(5);
  const [roomTypeId, setRoomTypeId] = useState<string>('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);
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

    if (testimonial) {
      setGuestName(testimonial.guestName);
      setStayType(testimonial.stayType || '');
      setLocation(testimonial.location || '');
      setQuote(testimonial.quote);
      setRating(testimonial.rating ?? 5);
      setRoomTypeId(testimonial.roomTypeId || '');
      setIsFeatured(testimonial.isFeatured);
      setIsActive(testimonial.isActive);
      setImageUrl(testimonial.imageUrl || '');
      setImageAlt(testimonial.imageAlt || '');
    } else {
      setGuestName('');
      setStayType('Weekend getaway');
      setLocation('Lagos, Nigeria');
      setQuote('');
      setRating(5);
      setRoomTypeId('');
      setIsFeatured(false);
      setIsActive(true);
      setImageUrl('');
      setImageAlt('');
    }
  }, [isOpen, testimonial]);

  if (!isOpen) return null;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', 'other');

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
        if (!imageAlt) setImageAlt(`Photo of guest ${guestName || 'reviewer'}`);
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

    if (imageUrl && (!imageAlt || imageAlt.trim() === '')) {
      setError('Alt text is required when a guest photo is uploaded.');
      return;
    }

    setIsSubmitting(true);

    const payload = {
      guestName,
      stayType: stayType || null,
      location: location || null,
      quote,
      rating,
      roomTypeId: roomTypeId || null,
      isFeatured,
      isActive,
      imageUrl: imageUrl || null,
      imageAlt: imageAlt || null,
    };

    try {
      await adminService.saveTestimonial(testimonial?.id, payload);

      toast.add({
        title: 'Saved',
        description: isEditing
          ? 'Testimonial updated.'
          : 'Testimonial created.',
        type: 'success',
      });

      onSave();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error saving testimonial.',
      );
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
      <DialogContent size="2xl" showCloseButton={false}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md bg-brand/10 p-2 text-brand">
              <MessageSquare className="size-4" />
            </div>
            <DialogTitle
              id="testimonial-dialog-title"
              className="text-base font-semibold text-ink"
            >
              {isEditing ? 'Edit Testimonial' : 'Add Guest Testimonial'}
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

          <div className="rounded-lg border-brand/20 bg-brand/5 p-3 text-xs text-ink">
            <p className="font-semibold">Privacy & Authenticity Reminder</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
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
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Full name, initials, or Anonymous"
                required
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="t-stay-type">Stay Type (Optional)</Label>
              <Input
                id="t-stay-type"
                value={stayType}
                onChange={(e) => setStayType(e.target.value)}
                placeholder="e.g. Business trip, Weekend stay"
                className="mt-1 min-h-10 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="t-location">Guest Location (Optional)</Label>
              <Input
                id="t-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Abuja, Nigeria"
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="t-room-type">Link Room Type (Optional)</Label>
              <select
                id="t-room-type"
                value={roomTypeId}
                onChange={(e) => setRoomTypeId(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-line bg-card px-2.5 text-xs"
              >
                <option value="">General Hotel Review</option>
                {roomTypes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="t-quote">Guest Quote / Comment *</Label>
              <span className="text-[11px] text-muted-foreground">
                {quote.length}/600
              </span>
            </div>
            <textarea
              id="t-quote"
              value={quote}
              onChange={(e) => setQuote(e.target.value.slice(0, 600))}
              placeholder="What the guest wrote about their stay..."
              rows={3}
              required
              className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          {/* Star Rating */}
          <div>
            <Label className="text-xs">Rating (Optional)</Label>
            <div className="mt-1 flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110"
                >
                  <Star
                    className={`size-5 ${
                      rating && rating >= star
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-muted-foreground/40'
                    }`}
                  />
                </button>
              ))}
              {rating && (
                <button
                  type="button"
                  onClick={() => setRating(null)}
                  className="ml-2 text-[11px] text-muted-foreground hover:text-ink"
                >
                  Clear rating
                </button>
              )}
            </div>
          </div>

          {/* Guest Photo */}
          <div className="space-y-2 rounded-card border border-line bg-muted/50 p-3">
            <Label className="text-xs font-semibold">
              Guest Photo (Optional)
            </Label>
            <div className="flex items-center gap-3">
              {imageUrl ? (
                <div className="relative size-16 overflow-hidden rounded-full border border-line bg-muted">
                  <Image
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
                <label className="flex size-16 cursor-pointer flex-col items-center justify-center rounded-full border border-dashed border-line bg-card text-muted-foreground hover:bg-muted hover:text-ink">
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
                  placeholder="Alt text (e.g. Portrait of guest)"
                  disabled={!imageUrl}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Featured on home */}
          <div className="flex items-center justify-between rounded-lg border border-line p-3">
            <div>
              <p className="text-xs font-semibold text-ink">
                Show in Home Carousel
              </p>
              <p className="text-[11px] text-muted-foreground">
                Highlighted on the home page testimonial section (up to 6
                allowed).
              </p>
            </div>
            <Switch checked={isFeatured} onCheckedChange={setIsFeatured} />
          </div>

          {/* Published */}
          <div className="flex items-center justify-between rounded-lg border border-line p-3">
            <div>
              <p className="text-xs font-semibold text-ink">Publish</p>
              <p className="text-[11px] text-muted-foreground">
                Visible on public room and about pages.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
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
                  : 'Create Testimonial'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
