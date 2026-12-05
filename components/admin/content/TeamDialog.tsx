/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Image from 'next/image';
import { AlertCircle, Upload, Users, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import type { TeamMemberAdminItem } from '@/types/content-admin.types';

interface TeamDialogProps {
  member: TeamMemberAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

export function TeamDialog({
  member,
  isOpen,
  onClose,
  onSave,
}: TeamDialogProps) {
  const isEditing = Boolean(member);

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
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

    if (member) {
      setName(member.name);
      setRole(member.role || '');
      setBio(member.bio || '');
      setEmail(member.email || '');
      setPhone(member.phone || '');
      setImageUrl(member.imageUrl || '');
      setImageAlt(member.imageAlt || '');
      setIsActive(member.isActive);
    } else {
      setName('');
      setRole('Operations Manager');
      setBio('');
      setEmail('');
      setPhone('');
      setImageUrl('');
      setImageAlt('');
      setIsActive(true);
    }
  }, [isOpen, member]);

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
        if (!imageAlt) setImageAlt(`Portrait of ${name || 'team member'}`);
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
      setError('Alt text is required when a photo is uploaded.');
      return;
    }

    setIsSubmitting(true);

    const payload = {
      name,
      role: role || null,
      bio: bio || null,
      email: email || null,
      phone: phone || null,
      imageUrl: imageUrl || null,
      imageAlt: imageAlt || null,
      isActive,
    };

    try {
      await adminService.saveTeamMember(member?.id, payload);

      toast.add({
        title: 'Saved',
        description: isEditing ? 'Team member updated.' : 'Team member added.',
        type: 'success',
      });

      onSave();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error saving team member.',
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
              <Users className="size-4" />
            </div>
            <DialogTitle
              id="team-dialog-title"
              className="text-base font-semibold text-ink"
            >
              {isEditing ? 'Edit Team Member' : 'Add Team Member'}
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
              <Label htmlFor="team-name">Full Name *</Label>
              <Input
                id="team-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Adebayo Ogunlesi"
                required
                className="mt-1 min-h-10 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="team-role">Role / Job Title</Label>
              <Input
                id="team-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. General Manager"
                className="mt-1 min-h-10 text-xs"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="team-bio">Short Bio (Up to 500 characters)</Label>
              <span className="text-[11px] text-muted-foreground">
                {bio.length}/500
              </span>
            </div>
            <textarea
              id="team-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 500))}
              placeholder="Background, experience and hospitality approach..."
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          {/* Photo */}
          <div className="space-y-2 rounded-card border border-line bg-muted/50 p-3">
            <Label className="text-xs font-semibold">
              Profile Photo (Optional)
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
                  placeholder="Alt text (e.g. Portrait of Adebayo)"
                  disabled={!imageUrl}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Published */}
          <div className="flex items-center justify-between rounded-lg border border-line p-3">
            <div>
              <p className="text-xs font-semibold text-ink">
                Publish on About Page
              </p>
              <p className="text-[11px] text-muted-foreground">
                The public About page displays published team members. If none
                are published, the team section is omitted.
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
                  : 'Create Member'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
