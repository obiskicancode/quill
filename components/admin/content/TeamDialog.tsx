/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Image from 'next/image';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Upload, Users, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useSaveTeamMember,
  useUploadGallery,
} from '@/hooks/services/admin/use-content';
import { TeamFormSchema } from '@/schemas/content-admin.schema';
import type {
  TeamFormInput,
  TeamFormOutput,
  TeamMemberAdminItem,
} from '@/types/content-admin.types';

interface TeamDialogProps {
  member: TeamMemberAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export function TeamDialog({ member, isOpen, onClose }: TeamDialogProps) {
  const uploadGalleryMutation = useUploadGallery();
  const saveTeamMemberMutation = useSaveTeamMember();

  const isEditing = Boolean(member);

  const form = useForm<TeamFormInput, unknown, TeamFormOutput>({
    resolver: zodResolver(TeamFormSchema),
    defaultValues: {
      name: '',
      role: 'Operations Manager',
      bio: '',
      email: '',
      phone: '',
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

  const bio = useWatch({ control, name: 'bio' }) ?? '';

  const imageUrl = useWatch({ control, name: 'imageUrl' }) ?? '';
  const setImageUrl = (value: TeamFormInput['imageUrl']) =>
    setValue('imageUrl', value, { shouldDirty: true, shouldValidate: true });
  const imageAlt = useWatch({ control, name: 'imageAlt' }) ?? '';
  const setImageAlt = (value: TeamFormInput['imageAlt']) =>
    setValue('imageAlt', value, { shouldDirty: true, shouldValidate: true });

  const isUploading = uploadGalleryMutation.isPending;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    reset(
      member
        ? {
            sortOrder: member.sortOrder,
            name: member.name,
            role: member.role || '',
            bio: member.bio || '',
            email: member.email || '',
            phone: member.phone || '',
            imageUrl: member.imageUrl || '',
            imageAlt: member.imageAlt || '',
            isActive: member.isActive,
          }
        : {
            name: '',
            role: 'Operations Manager',
            bio: '',
            email: '',
            phone: '',
            imageUrl: '',
            imageAlt: '',
            isActive: true,
          },
    );
  }, [isOpen, member, reset]);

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
        if (!imageAlt) setImageAlt(`Portrait of ${name || 'team member'}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : ERROR_MESSAGES.UPLOAD_FAILED,
      );
    }
  }

  async function handleSubmit(payload: TeamFormOutput) {
    if (isUploading) return;
    setError(null);

    try {
      await saveTeamMemberMutation.mutateAsync([member?.id, payload]);

      toast.add({
        title: 'Saved',
        description: isEditing ? 'Team member updated.' : 'Team member added.',
        type: 'success',
      });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.ERROR_SAVING_TEAM_MEMBER,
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
              <Users className="size-4" />
            </div>
            <DialogTitle
              id="team-dialog-title"
              className="text-body font-semibold text-ink"
            >
              {isEditing ? 'Edit Team Member' : 'Add Team Member'}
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
                <Label htmlFor="team-name">Full Name *</Label>
                <Input
                  id="team-name"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'team-name-error' : undefined}
                  {...register('name')}
                  placeholder="e.g. Adebayo Ogunlesi"
                  required
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.name && (
                  <p
                    id="team-name-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="team-role">Role / Job Title</Label>
                <Input
                  id="team-role"
                  aria-invalid={Boolean(errors.role)}
                  aria-describedby={errors.role ? 'team-role-error' : undefined}
                  {...register('role')}
                  placeholder="e.g. General Manager"
                  className="mt-1 min-h-10 text-caption"
                />
                {errors.role && (
                  <p
                    id="team-role-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {errors.role.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="team-bio">
                  Short Bio (Up to 500 characters)
                </Label>
                <span className="text-caption text-muted-foreground">
                  {bio.length}/500
                </span>
              </div>
              <Textarea
                id="team-bio"
                aria-invalid={Boolean(errors.bio)}
                aria-describedby={errors.bio ? 'team-bio-error' : undefined}
                {...register('bio')}
                maxLength={500}
                placeholder="Background, experience and hospitality approach..."
                rows={3}
                className="mt-1 w-full rounded-md border border-line bg-card p-2.5 text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {errors.bio && (
                <p
                  id="team-bio-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.bio.message}
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-card border border-line bg-muted/50 p-3">
              <Label className="text-caption font-semibold">
                Profile Photo (Optional)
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
                    id="TeamDialog-imageAlt"
                    aria-label="imageAlt"
                    aria-invalid={Boolean(errors.imageAlt)}
                    aria-describedby={
                      errors.imageAlt ? 'team-imageAlt-error' : undefined
                    }
                    {...register('imageAlt')}
                    placeholder="Alt text (e.g. Portrait of Adebayo)"
                    disabled={!imageUrl}
                    className="h-9 text-caption"
                  />
                  {errors.imageAlt && (
                    <p
                      id="team-imageAlt-error"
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
                  Publish on About Page
                </p>
                <p className="text-caption text-muted-foreground">
                  The public About page displays published team members. If none
                  are published, the team section is omitted.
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
                    : 'Create Member'}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
