'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';

import { ServiceError } from '@/app/api/services/base.service';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import type { SocialLink } from '@/db/types';
import {
  useCreateSocialLink,
  useDeleteSocialLink,
} from '@/hooks/services/admin/use-settings';
import { SocialLinkInputSchema } from '@/schemas/settings-admin.schema';

const ALLOWED_PLATFORMS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'tripadvisor', label: 'TripAdvisor' },
  { value: 'linkedin', label: 'LinkedIn' },
];

interface SocialLinksManagerProps {
  links: SocialLink[];
  onRefresh: () => Promise<void>;
}

export function SocialLinksManager({
  links,
  onRefresh,
}: SocialLinksManagerProps) {
  const createSocialLinkMutation = useCreateSocialLink();
  const deleteSocialLinkMutation = useDeleteSocialLink();

  const [isOpen, setIsOpen] = useState(false);
  const form = useForm<
    z.input<typeof SocialLinkInputSchema>,
    unknown,
    z.output<typeof SocialLinkInputSchema>
  >({
    resolver: zodResolver(SocialLinkInputSchema),
    defaultValues: { platform: 'instagram', url: '' },
  });
  const isSubmitting =
    form.formState.isSubmitting || createSocialLinkMutation.isPending;

  const availablePlatforms = ALLOWED_PLATFORMS.filter(
    (p) =>
      !links.some((l) => l.platform.toLowerCase() === p.value.toLowerCase()),
  );

  async function handleAddLink(values: z.output<typeof SocialLinkInputSchema>) {
    if (createSocialLinkMutation.isPending) return;
    try {
      await createSocialLinkMutation.mutateAsync([
        { ...values, isActive: true, sortOrder: links.length },
      ]);

      toast.add({ title: 'Social link added', type: 'success' });
      setIsOpen(false);
      form.reset();
      await onRefresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_CREATE_SOCIAL_LINK,
        type: 'error',
      });
    }
  }

  async function handleDeleteLink(id: string) {
    if (deleteSocialLinkMutation.isPending) return;
    try {
      await deleteSocialLinkMutation.mutateAsync([id]);

      toast.add({ title: 'Social link removed', type: 'success' });
      await onRefresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_DELETE_LINK,
        type: 'error',
      });
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-body font-semibold">Social links</h3>
        {availablePlatforms.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setIsOpen(true)}
            className="min-h-11"
          >
            <Plus className="mr-1.5 size-4" /> Add platform
          </Button>
        )}
      </div>

      <div className="space-y-2">
        {links.map((link) => (
          <div
            key={link.id}
            className="flex items-center justify-between gap-3 rounded-control border border-line bg-card p-3 text-small"
          >
            <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <span className="text-caption font-semibold tracking-wider uppercase">
                {link.platform}
              </span>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-muted-foreground underline hover:text-ink"
              >
                {link.url}
              </a>
            </div>

            <Button
              variant="ghost"
              size="icon-sm"
              type="button"
              onClick={() => handleDeleteLink(link.id)}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-destructive hover:bg-destructive/10"
              aria-label={`Remove ${link.platform} link`}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}

        {links.length === 0 && (
          <p className="rounded-control border border-dashed border-line py-4 text-center text-small text-muted-foreground">
            No social accounts configured yet.
          </p>
        )}
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Add social link</DialogTitle>
            <DialogDescription>
              Use one HTTPS link per platform.
            </DialogDescription>
          </DialogHeader>

          <DialogBody
            className="space-y-4"
            render={
              <form
                id="social-link-form"
                noValidate
                onSubmit={form.handleSubmit(handleAddLink)}
              />
            }
          >
            <fieldset disabled={isSubmitting} className="contents">
              <div>
                <Label htmlFor="platformSelect">Platform</Label>
                <Controller
                  control={form.control}
                  name="platform"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="platformSelect"
                        className="mt-1 min-h-11"
                      >
                        <SelectValue placeholder="Select platform" />
                      </SelectTrigger>
                      <SelectContent>
                        {availablePlatforms.map((p) => (
                          <SelectItem key={p.value} value={p.value}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div>
                <Label htmlFor="socialUrl">Profile URL *</Label>
                <Input
                  id="socialUrl"
                  {...form.register('url')}
                  aria-invalid={Boolean(form.formState.errors.url)}
                  aria-describedby={
                    form.formState.errors.url ? 'social-url-error' : undefined
                  }
                  placeholder="https://instagram.com/quillapartments"
                  className="mt-1 min-h-11"
                />
                {form.formState.errors.url && (
                  <p
                    id="social-url-error"
                    role="alert"
                    className="mt-1 text-caption text-destructive"
                  >
                    {form.formState.errors.url.message}
                  </p>
                )}
              </div>
            </fieldset>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="social-link-form"
              loading={isSubmitting}
            >
              Add link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
