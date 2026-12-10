'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Image as ImageIcon, Upload } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import {
  BrandColorsLivePreview,
  ColorContrastChecker,
} from '@/components/admin/settings/ColorContrastChecker';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAdminSettings,
  useSaveAdminSettings,
  useUploadBrandAsset,
} from '@/hooks/services/admin/use-settings';
import { generalSettingsDefaults } from '@/lib/forms/settings-defaults';
import { GeneralSettingsFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  GeneralSettingsFormInput,
  GeneralSettingsFormOutput,
} from '@/types/settings-admin.types';

function GeneralSettingsEditor({
  initialSettings,
}: {
  initialSettings: AdminSettingsData;
}) {
  const form = useForm<
    GeneralSettingsFormInput,
    unknown,
    GeneralSettingsFormOutput
  >({
    resolver: zodResolver(GeneralSettingsFormSchema),
    defaultValues: generalSettingsDefaults(initialSettings),
  });

  const uploadBrandAssetMutation = useUploadBrandAsset();
  const saveAdminSettingsMutation = useSaveAdminSettings();

  const router = useRouter();

  const settings = useWatch({ control: form.control, name: 'settings' });

  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );
  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState<
    'logo' | 'favicon' | 'hero' | null
  >(null);

  function updateField<K extends keyof GeneralSettingsFormInput['settings']>(
    key: K,
    value: GeneralSettingsFormInput['settings'][K],
  ) {
    form.setValue(
      'settings',
      { ...form.getValues('settings'), [key]: value },
      { shouldDirty: true },
    );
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
      const res = await uploadBrandAssetMutation.mutateAsync([formData]);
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
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof Error
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_UPLOAD_IMAGE,
        type: 'error',
      });
    } finally {
      setIsUploading(null);
    }
  }

  async function submitSettings(values: GeneralSettingsFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'general',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'General settings saved', type: 'success' });
      form.reset(form.getValues());
      setInitialVersion(data.data.settings.updatedAt);
      router.refresh();
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409)
        setStaleError(error.message);
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof Error
            ? error.message
            : ERROR_MESSAGES.COULD_NOT_CONNECT_TO_SERVER,
        type: 'error',
      });
    }
  }

  const handleSave = form.handleSubmit(submitSettings);

  const descLength = settings.description?.length || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="General Settings"
        description="Brand identity, visual assets, legal information and hero presentation."
      />

      <SettingsNav />
      <div role="alert">
        {Object.keys(form.formState.errors).length > 0 &&
          'Please check the highlighted fields below.'}
      </div>

      <form noValidate onSubmit={handleSave} className="space-y-6">
        <fieldset disabled={isSaving} className="contents">
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Property Identity
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="displayName">Display Name *</Label>
                <>
                  <Input
                    {...form.register('settings.displayName')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.displayName', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.displayName', form.formState)
                        .error
                        ? 'displayName-validation-error'
                        : undefined
                    }
                    id="displayName"
                    value={settings.displayName || ''}
                    onChange={(e) => updateField('displayName', e.target.value)}
                    placeholder="Quill Apartments"
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.displayName', form.formState)
                    .error && (
                    <p
                      id="displayName-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.displayName',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="legalName">Legal Entity Name</Label>
                <>
                  <Input
                    {...form.register('settings.legalName')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.legalName', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.legalName', form.formState)
                        .error
                        ? 'legalName-validation-error'
                        : undefined
                    }
                    id="legalName"
                    value={settings.legalName || ''}
                    onChange={(e) => updateField('legalName', e.target.value)}
                    placeholder="Quill Hospitality Ventures Ltd"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.legalName', form.formState)
                    .error && (
                    <p
                      id="legalName-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.legalName', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="regNumber">
                  Company Registration / RC Number
                </Label>
                <>
                  <Input
                    {...form.register('settings.registrationNumber')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.registrationNumber',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.registrationNumber',
                        form.formState,
                      ).error
                        ? 'regNumber-validation-error'
                        : undefined
                    }
                    id="regNumber"
                    value={settings.registrationNumber || ''}
                    onChange={(e) =>
                      updateField('registrationNumber', e.target.value)
                    }
                    placeholder="RC-1234567"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState(
                    'settings.registrationNumber',
                    form.formState,
                  ).error && (
                    <p
                      id="regNumber-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.registrationNumber',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="tagline">Tagline</Label>
                <>
                  <Input
                    {...form.register('settings.tagline')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.tagline', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.tagline', form.formState)
                        .error
                        ? 'tagline-validation-error'
                        : undefined
                    }
                    id="tagline"
                    value={settings.tagline || ''}
                    onChange={(e) => updateField('tagline', e.target.value)}
                    placeholder="Uncompromising elegance in the heart of Lagos"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.tagline', form.formState)
                    .error && (
                    <p
                      id="tagline-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.tagline', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="propertyType">Property Type</Label>
                <>
                  <Input
                    {...form.register('settings.propertyType')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.propertyType',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.propertyType',
                        form.formState,
                      ).error
                        ? 'propertyType-validation-error'
                        : undefined
                    }
                    id="propertyType"
                    value={settings.propertyType || ''}
                    onChange={(e) =>
                      updateField('propertyType', e.target.value)
                    }
                    placeholder="Boutique Hotel & Serviced Apartments"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.propertyType', form.formState)
                    .error && (
                    <p
                      id="propertyType-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.propertyType',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="yearEstablished">Year Established</Label>
                <>
                  <Input
                    {...form.register('settings.yearEstablished')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.yearEstablished',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.yearEstablished',
                        form.formState,
                      ).error
                        ? 'yearEstablished-validation-error'
                        : undefined
                    }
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
                  {form.getFieldState(
                    'settings.yearEstablished',
                    form.formState,
                  ).error && (
                    <p
                      id="yearEstablished-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.yearEstablished',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="description">
                  Short Description (Max 500 characters)
                </Label>
                <span
                  className={`text-caption ${descLength > 500 ? 'font-bold text-destructive' : 'text-muted-foreground'}`}
                >
                  {descLength} / 500
                </span>
              </div>
              <>
                <Textarea
                  {...form.register('settings.description')}
                  aria-invalid={Boolean(
                    form.getFieldState('settings.description', form.formState)
                      .error,
                  )}
                  aria-describedby={
                    form.getFieldState('settings.description', form.formState)
                      .error
                      ? 'description-validation-error'
                      : undefined
                  }
                  id="description"
                  rows={3}
                  value={settings.description || ''}
                  onChange={(e) =>
                    updateField('description', e.target.value.slice(0, 500))
                  }
                  placeholder="Quill Apartments offers premium serviced accommodations designed for business travellers and extended stays."
                  className="mt-1"
                />
                {form.getFieldState('settings.description', form.formState)
                  .error && (
                  <p
                    id="description-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('settings.description', form.formState)
                        .error?.message
                    }
                  </p>
                )}
              </>
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Visual Brand Assets
            </h2>

            <div className="grid gap-6 sm:grid-cols-2">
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
                        {isUploading === 'logo'
                          ? 'Uploading...'
                          : 'Upload Logo'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(e) => handleFileUpload(e, 'logo')}
                        disabled={isUploading !== null}
                      />
                    </label>
                    <p className="text-caption text-muted-foreground">
                      PNG, WebP or JPEG up to 2 MB (min 120x40px). No SVGs.
                    </p>
                  </div>
                </div>

                <div>
                  <Label htmlFor="logoAlt">Logo Alt Text</Label>
                  <>
                    <Input
                      {...form.register('settings.logoAlt')}
                      aria-invalid={Boolean(
                        form.getFieldState('settings.logoAlt', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('settings.logoAlt', form.formState)
                          .error
                          ? 'logoAlt-validation-error'
                          : undefined
                      }
                      id="logoAlt"
                      value={settings.logoAlt || ''}
                      onChange={(e) => updateField('logoAlt', e.target.value)}
                      placeholder="Quill Apartments logo emblem"
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState('settings.logoAlt', form.formState)
                      .error && (
                      <p
                        id="logoAlt-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('settings.logoAlt', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                </div>
              </div>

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
                    <p className="text-caption text-muted-foreground">
                      Square PNG of at least 512x512 pixels.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
              <h2 className="font-display text-body font-semibold">
                Brand Colors &amp; Accessibility
              </h2>
              <p className="text-small text-muted-foreground">
                Colors are tested for WCAG 2.1 AA text contrast (minimum 4.5:1
                ratio). Warnings do not block saving.
              </p>

              <Controller
                control={form.control}
                name="settings.primaryColor"
                render={({ field }) => (
                  <ColorContrastChecker
                    inputRef={field.ref}
                    onBlur={field.onBlur}
                    error={
                      form.formState.errors.settings?.primaryColor?.message
                    }
                    label="Primary Brand Color"
                    value={field.value ?? ''}
                    onChange={(hex) => updateField('primaryColor', hex)}
                    helperText="Used on primary buttons, main hero accents, and branded headers."
                  />
                )}
              />

              <Controller
                control={form.control}
                name="settings.secondaryColor"
                render={({ field }) => (
                  <ColorContrastChecker
                    inputRef={field.ref}
                    onBlur={field.onBlur}
                    error={
                      form.formState.errors.settings?.secondaryColor?.message
                    }
                    label="Secondary Accent Color"
                    value={field.value ?? ''}
                    onChange={(hex) => updateField('secondaryColor', hex)}
                    helperText="Used on special badges, highlights, and subtle accent elements."
                  />
                )}
              />
            </Card>

            <BrandColorsLivePreview
              primaryColor={settings.primaryColor ?? ''}
              secondaryColor={settings.secondaryColor ?? ''}
              hotelName={settings.displayName || 'Quill Apartments'}
            />
          </div>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Homepage Hero Presentation
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="heroTitle">Hero Headline</Label>
                <>
                  <Input
                    {...form.register('settings.heroTitle')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.heroTitle', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.heroTitle', form.formState)
                        .error
                        ? 'heroTitle-validation-error'
                        : undefined
                    }
                    id="heroTitle"
                    value={settings.heroTitle || ''}
                    onChange={(e) => updateField('heroTitle', e.target.value)}
                    placeholder="Experience Quiet Luxury in Victoria Island"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.heroTitle', form.formState)
                    .error && (
                    <p
                      id="heroTitle-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.heroTitle', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="heroSubtitle">Hero Subtitle</Label>
                <>
                  <Input
                    {...form.register('settings.heroSubtitle')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.heroSubtitle',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.heroSubtitle',
                        form.formState,
                      ).error
                        ? 'heroSubtitle-validation-error'
                        : undefined
                    }
                    id="heroSubtitle"
                    value={settings.heroSubtitle || ''}
                    onChange={(e) =>
                      updateField('heroSubtitle', e.target.value)
                    }
                    placeholder="Boutique hospitality crafted for discerning travellers"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.heroSubtitle', form.formState)
                    .error && (
                    <p
                      id="heroSubtitle-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.heroSubtitle',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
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
                  <p className="text-caption text-muted-foreground">
                    High-res WebP/JPEG (min 1200x600px, max 5 MB).
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            scopeNote="Applies immediately to public website pages and branded email templates."
          />
        </fieldset>
      </form>
    </div>
  );
}

export default function GeneralSettingsPage() {
  const settingsQuery = useAdminSettings();

  if (settingsQuery.isPending)
    return (
      <div className="p-8 text-center text-muted-foreground">
        Loading settings...
      </div>
    );
  if (settingsQuery.isError)
    return (
      <div role="alert">
        Could not load settings.{' '}
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => {
            void settingsQuery.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  return <GeneralSettingsEditor initialSettings={settingsQuery.data.data} />;
}
