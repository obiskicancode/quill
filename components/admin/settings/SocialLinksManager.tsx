'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { apiClient } from '@/app/api/axiosInstance';
import { Button } from '@/components/ui/button';
import {
  Dialog,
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
import type { SocialLink } from '@/db/types';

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
  const [isOpen, setIsOpen] = useState(false);
  const [platform, setPlatform] = useState('instagram');
  const [url, setUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availablePlatforms = ALLOWED_PLATFORMS.filter(
    (p) =>
      !links.some((l) => l.platform.toLowerCase() === p.value.toLowerCase()),
  );

  async function handleAddLink() {
    if (!url.startsWith('https://')) {
      toast.add({
        title: 'Invalid URL',
        description: 'Social links must start with https://',
        type: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient(
        '/api/admin/social-links'.replace(/^\/api(?=\/)/, ''),
        {
          method: 'POST',
          data: {
            platform,
            url,
            isActive: true,
            sortOrder: links.length,
          },
          validateStatus: () => true,
        },
      );

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({ title: 'Error', description: data.message, type: 'error' });
        return;
      }

      toast.add({ title: 'Social link added', type: 'success' });
      setIsOpen(false);
      setUrl('');
      await onRefresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to create social link.',
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteLink(id: string) {
    try {
      const res = await apiClient(
        `/api/admin/social-links/${id}`.replace(/^\/api(?=\/)/, ''),
        {
          method: 'DELETE',
          validateStatus: () => true,
        },
      );
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Error',
          description: 'Failed to delete link.',
          type: 'error',
        });
        return;
      }
      toast.add({ title: 'Social link removed', type: 'success' });
      await onRefresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to delete link.',
        type: 'error',
      });
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-base font-semibold">Social Media Links</Label>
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
            className="flex items-center justify-between rounded-control border border-line bg-card p-3 text-small"
          >
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold tracking-wider uppercase">
                {link.platform}
              </span>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="max-w-xs truncate text-muted-foreground underline hover:text-ink"
              >
                {link.url}
              </a>
            </div>

            <button
              type="button"
              onClick={() => handleDeleteLink(link.id)}
              className="inline-flex size-8 items-center justify-center rounded-control text-destructive hover:bg-destructive/10"
              aria-label={`Remove ${link.platform} link`}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}

        {links.length === 0 && (
          <p className="rounded-control border border-dashed border-line py-4 text-center text-small text-muted-foreground">
            No social accounts configured yet.
          </p>
        )}
      </div>

      {/* Add Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Social Profile</DialogTitle>
            <DialogDescription>
              One link allowed per supported platform. Must start with https://.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="platformSelect">Platform</Label>
              <Select
                value={platform}
                onValueChange={(val) => val && setPlatform(val)}
              >
                <SelectTrigger id="platformSelect" className="mt-1 min-h-11">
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
            </div>

            <div>
              <Label htmlFor="socialUrl">Profile URL *</Label>
              <Input
                id="socialUrl"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://instagram.com/delahotel"
                className="mt-1 min-h-11"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={isSubmitting}
              onClick={handleAddLink}
            >
              Add Link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
