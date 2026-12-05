'use client';

import { useRouter } from 'next/navigation';
import { Image as ImageIcon, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import {
  BrandColorsLivePreview,
  ColorContrastChecker,
} from '@/components/admin/settings/ColorContrastChecker';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import type { AdminHotelSettings as HotelSettings } from '@/types/settings-admin.types';

export default function GeneralSettingsPage() {
  const router = useRouter();

  const [settings, setSettings] = useState<Partial<HotelSettings>>({});
  const [initialVersion, setInitialVersion] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState<
    'logo' | 'favicon' | 'hero' | null
  >(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await adminService.getAdminSettings();
        const data = res;
        if (data.data?.settings) {
          setSettings(data.data.settings);
          setInitialVersion(data.data.settings.updatedAt);
        }
      } catch (error) {
        if (error instanceof ServiceError && error.status === 409)
          setStaleError(error.message);
        toast.add({
          title: 'Error',
          description:
            error instanceof Error
              ? error.message
              : 'Failed to load hotel settings.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  function updateField<K extends keyof HotelSettings>(
    key: K,
    value: HotelSettings[K],
  ) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setStaleError(null);
  }

  async function handleFileUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    assetType: 'logo' | 'favicon' | 'hero',
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(assetType);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('assetType', assetType);

    try {
      const res = await adminService.uploadBrandAsset(formData);
      const data = res;

      if (assetType === 'logo') {
        updateField('logoUrl', data.data.url);
      } else if (assetType === 'favicon') {
        updateField('faviconUrl', data.data.url);
      } else if (assetType === 'hero') {
        updateField('heroImageUrl', data.data.url);
      }

      toast.add({
        title: 'Image uploaded',
        description: 'Asset processed and optimized.',
        type: 'success',
      });
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409)
        setStaleError(error.message);
      toast.add({
        title: 'Error',
        description:
          error instanceof Error ? error.message : 'Failed to upload image.',
        type: 'error',
      });
    } finally {
      setIsUploading(null);
    }
  }

  async function handleSave() {
    setIsSaving(true);
    setStaleError(null);

    try {
      const res = await adminService.saveAdminSettings(
        'general',
        {
          version: initialVersion,
          displayName: settings.displayName,
          legalName: settings.legalName,
          registrationNumber: settings.registrationNumber,
          tagline: settings.tagline,
          propertyType: settings.propertyType ?? 'Hotel / Apartment',
          yearEstablished: settings.yearEstablished
            ? Number(settings.yearEstablished)
            : null,
          description: settings.description,
          logoUrl: settings.logoUrl,
          logoAlt: settings.logoAlt,
          faviconUrl: settings.faviconUrl,
          primaryColor: settings.primaryColor ?? '#e8a317',
          secondaryColor: settings.secondaryColor ?? '#efede8',
          heroTitle: settings.heroTitle,
          heroSubtitle: settings.heroSubtitle,
          heroImageUrl: settings.heroImageUrl,
          heroImageAlt: settings.heroImageAlt,
        },
        initialVersion,
      );

      const data = res;

      toast.add({ title: 'General settings saved', type: 'success' });
      setIsDirty(false);
      setInitialVersion(data.data.settings.updatedAt);
      router.refresh();
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409)
        setStaleError(error.message);
      toast.add({
        title: 'Error',
        description:
          error instanceof Error
            ? error.message
            : 'Could not connect to server.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Loading settings...
      </div>
    );
  }

  const descLength = settings.description?.length || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="General Settings"
        description="Brand identity, visual assets, legal information and hero presentation."
      />

      <SettingsNav />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-6"
      >
        {/* Brand Information */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Property Identity
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="displayName">Display Name *</Label>
              <Input
                id="displayName"
                value={settings.displayName || ''}
                onChange={(e) => updateField('displayName', e.target.value)}
                placeholder="Dela Luxury Apartments"
                className="mt-1 min-h-11"
                required
              />
            </div>

            <div>
              <Label htmlFor="legalName">Legal Entity Name</Label>
              <Input
                id="legalName"
                value={settings.legalName || ''}
                onChange={(e) => updateField('legalName', e.target.value)}
                placeholder="Dela Hospitality Ventures Ltd"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="regNumber">
                Company Registration / RC Number
              </Label>
              <Input
                id="regNumber"
                value={settings.registrationNumber || ''}
                onChange={(e) =>
                  updateField('registrationNumber', e.target.value)
                }
                placeholder="RC-1234567"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="tagline">Tagline</Label>
              <Input
                id="tagline"
                value={settings.tagline || ''}
                onChange={(e) => updateField('tagline', e.target.value)}
                placeholder="Uncompromising elegance in the heart of Lagos"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="propertyType">Property Type</Label>
              <Input
                id="propertyType"
                value={settings.propertyType || ''}
                onChange={(e) => updateField('propertyType', e.target.value)}
                placeholder="Boutique Hotel & Serviced Apartments"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="yearEstablished">Year Established</Label>
              <Input
                id="yearEstablished"
                type="number"
                min={1900}
                max={new Date().getFullYear()}
                value={settings.yearEstablished || ''}
                onChange={(e) =>
                  updateField('yearEstablished', Number(e.target.value))
                }
                placeholder="2024"
                className="mt-1 min-h-11"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="description">
                Short Description (Max 500 characters)
              </Label>
              <span
                className={`text-xs ${descLength > 500 ? 'font-bold text-destructive' : 'text-muted-foreground'}`}
              >
                {descLength} / 500
              </span>
            </div>
            <Textarea
              id="description"
              rows={3}
              value={settings.description || ''}
              onChange={(e) =>
                updateField('description', e.target.value.slice(0, 500))
              }
              placeholder="Dela Luxury Apartments offers premium serviced accommodations designed for business travellers and extended stays."
              className="mt-1"
            />
          </div>
        </Card>

        {/* Visual Brand Assets */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Visual Brand Assets
          </h2>

          <div className="grid gap-6 sm:grid-cols-2">
            {/* Logo */}
            <div className="space-y-3">
              <Label>Hotel Logo</Label>
              <div className="flex items-center gap-4">
                <div className="grid size-20 place-items-center overflow-hidden rounded-control border border-line bg-paper">
                  {settings.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={settings.logoUrl}
                      alt={settings.logoAlt || 'Hotel logo'}
                      className="size-full object-contain p-2"
                    />
                  ) : (
                    <ImageIcon className="size-8 text-muted-foreground/50" />
                  )}
                </div>

                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 text-small font-semibold hover:bg-ink/5">
                    <Upload className="size-4" />
                    <span>
                      {isUploading === 'logo' ? 'Uploading...' : 'Upload Logo'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => handleFileUpload(e, 'logo')}
                      disabled={isUploading !== null}
                    />
                  </label>
                  <p className="text-xs text-muted-foreground">
                    PNG, WebP or JPEG up to 2 MB (min 120x40px). No SVGs.
                  </p>
                </div>
              </div>

              <div>
                <Label htmlFor="logoAlt">Logo Alt Text</Label>
                <Input
                  id="logoAlt"
                  value={settings.logoAlt || ''}
                  onChange={(e) => updateField('logoAlt', e.target.value)}
                  placeholder="Dela Hotel logo emblem"
                  className="mt-1 min-h-11"
                />
              </div>
            </div>

            {/* Favicon */}
            <div className="space-y-3">
              <Label>Favicon</Label>
              <div className="flex items-center gap-4">
                <div className="grid size-20 place-items-center overflow-hidden rounded-control border border-line bg-paper">
                  {settings.faviconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={settings.faviconUrl}
                      alt="Favicon"
                      className="size-12 object-contain"
                    />
                  ) : (
                    <ImageIcon className="size-8 text-muted-foreground/50" />
                  )}
                </div>

                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 text-small font-semibold hover:bg-ink/5">
                    <Upload className="size-4" />
                    <span>
                      {isUploading === 'favicon'
                        ? 'Uploading...'
                        : 'Upload Favicon'}
                    </span>
                    <input
                      type="file"
                      accept="image/png"
                      className="sr-only"
                      onChange={(e) => handleFileUpload(e, 'favicon')}
                      disabled={isUploading !== null}
                    />
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Square PNG of at least 512x512 pixels.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Brand Colors with WCAG Contrast Checker & Live Preview */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-base font-semibold">
              Brand Colors &amp; Accessibility
            </h2>
            <p className="text-small text-muted-foreground">
              Colors are tested for WCAG 2.1 AA text contrast (minimum 4.5:1
              ratio). Warnings do not block saving.
            </p>

            <ColorContrastChecker
              label="Primary Brand Color"
              value={settings.primaryColor || '#e8a317'}
              onChange={(hex) => updateField('primaryColor', hex)}
              helperText="Used on primary buttons, main hero accents, and branded headers."
            />

            <ColorContrastChecker
              label="Secondary Accent Color"
              value={settings.secondaryColor || '#efede8'}
              onChange={(hex) => updateField('secondaryColor', hex)}
              helperText="Used on special badges, highlights, and subtle accent elements."
            />
          </Card>

          <BrandColorsLivePreview
            primaryColor={settings.primaryColor || '#e8a317'}
            secondaryColor={settings.secondaryColor || '#efede8'}
            hotelName={settings.displayName || 'Dela Hotel'}
          />
        </div>

        {/* Homepage Hero Presentation */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Homepage Hero Presentation
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="heroTitle">Hero Headline</Label>
              <Input
                id="heroTitle"
                value={settings.heroTitle || ''}
                onChange={(e) => updateField('heroTitle', e.target.value)}
                placeholder="Experience Quiet Luxury in Victoria Island"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="heroSubtitle">Hero Subtitle</Label>
              <Input
                id="heroSubtitle"
                value={settings.heroSubtitle || ''}
                onChange={(e) => updateField('heroSubtitle', e.target.value)}
                placeholder="Boutique hospitality crafted for discerning travellers"
                className="mt-1 min-h-11"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <Label>Hero Background Image</Label>
            <div className="flex items-center gap-4">
              <div className="grid h-24 w-40 place-items-center overflow-hidden rounded-control border border-line bg-paper">
                {settings.heroImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.heroImageUrl}
                    alt={settings.heroImageAlt || 'Hero background'}
                    className="size-full object-cover"
                  />
                ) : (
                  <ImageIcon className="size-8 text-muted-foreground/50" />
                )}
              </div>

              <div className="flex-1 space-y-1.5">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 text-small font-semibold hover:bg-ink/5">
                  <Upload className="size-4" />
                  <span>
                    {isUploading === 'hero'
                      ? 'Uploading...'
                      : 'Upload Hero Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => handleFileUpload(e, 'hero')}
                    disabled={isUploading !== null}
                  />
                </label>
                <p className="text-xs text-muted-foreground">
                  High-res WebP/JPEG (min 1200x600px, max 5 MB).
                </p>
              </div>
            </div>
          </div>
        </Card>

        {/* Save Bar */}
        <SaveBar
          isDirty={isDirty}
          isSaving={isSaving}
          staleError={staleError}
          onSave={handleSave}
          onReviewStale={() => window.location.reload()}
          scopeNote="Applies immediately to public website pages and branded email templates."
        />
      </form>
    </div>
  );
}
