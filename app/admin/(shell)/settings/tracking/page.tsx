'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Cookie } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAdminSettings,
  useSaveAdminSettings,
} from '@/hooks/services/admin/use-settings';
import { trackingSettingsDefaults } from '@/lib/forms/settings-defaults';
import { TrackingSettingsFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  TrackingSettingsFormInput,
  TrackingSettingsFormOutput,
} from '@/types/settings-admin.types';

const AVAILABLE_LANGUAGES = [
  { code: 'en', label: 'English (Default)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'zh', label: 'Chinese (Simplified)' },
  { code: 'ar', label: 'Arabic (العربية)' },
];

function TrackingSettingsEditor({
  initialSettings,
}: {
  initialSettings: AdminSettingsData;
}) {
  const form = useForm<
    TrackingSettingsFormInput,
    unknown,
    TrackingSettingsFormOutput
  >({
    resolver: zodResolver(TrackingSettingsFormSchema),
    defaultValues: trackingSettingsDefaults(initialSettings),
  });

  const saveAdminSettingsMutation = useSaveAdminSettings();

  const router = useRouter();

  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );

  const gaId = useWatch({ control: form.control, name: 'gaId' }) ?? '';
  function setGaId(value: TrackingSettingsFormInput['gaId']) {
    form.setValue('gaId', value, { shouldDirty: true });
  }
  const pixelId = useWatch({ control: form.control, name: 'pixelId' }) ?? '';
  function setPixelId(value: TrackingSettingsFormInput['pixelId']) {
    form.setValue('pixelId', value, { shouldDirty: true });
  }
  const selectedLanguages = useWatch({
    control: form.control,
    name: 'selectedLanguages',
  }) ?? ['en'];
  function setSelectedLanguages(
    next:
      | TrackingSettingsFormInput['selectedLanguages']
      | ((
          previous: TrackingSettingsFormInput['selectedLanguages'],
        ) => TrackingSettingsFormInput['selectedLanguages']),
  ) {
    form.setValue(
      'selectedLanguages',
      typeof next === 'function'
        ? next(form.getValues('selectedLanguages'))
        : next,
      { shouldDirty: true },
    );
  }

  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  function toggleLanguage(code: string) {
    if (code === 'en') return; // English is mandatory base
    setSelectedLanguages((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function submitSettings(values: TrackingSettingsFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'tracking',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'Tracking settings saved', type: 'success' });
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tracking & Language Settings"
        description="Analytics tags, Meta pixel IDs, cookie consent behavior and language intent."
      />

      <SettingsNav />
      <div role="alert">
        {Object.keys(form.formState.errors).length > 0 &&
          'Please check the highlighted fields below.'}
      </div>

      <div className="flex items-start gap-3 rounded-card border border-line bg-card p-4 shadow-xs">
        <Cookie className="mt-0.5 size-5 shrink-0 text-brand-ink" aria-hidden />
        <p className="text-small text-muted-foreground">
          <strong className="text-ink">Privacy &amp; Cookie Consent:</strong>{' '}
          Google Analytics and the Meta Pixel only load on public guest browsers
          after the visitor explicitly accepts analytics cookies via the cookie
          consent banner.
        </p>
      </div>

      <form noValidate onSubmit={handleSave} className="space-y-6">
        <fieldset disabled={isSaving} className="contents">
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Web Measurement &amp; Pixels
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="gaId">Google Analytics 4 Measurement ID</Label>
                <>
                  <Input
                    {...form.register('gaId')}
                    aria-invalid={Boolean(
                      form.getFieldState('gaId', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('gaId', form.formState).error
                        ? 'gaId-validation-error'
                        : undefined
                    }
                    id="gaId"
                    value={gaId}
                    onChange={(e) => {
                      setGaId(e.target.value.trim().toUpperCase());
                    }}
                    placeholder="G-XXXXXXXXXX"
                    className="mt-1 min-h-11 font-mono uppercase"
                  />
                  {form.getFieldState('gaId', form.formState).error && (
                    <p
                      id="gaId-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('gaId', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  Format: G- followed by letters and numbers.
                </p>
              </div>

              <div>
                <Label htmlFor="pixelId">Meta Pixel ID (Facebook)</Label>
                <>
                  <Input
                    {...form.register('pixelId')}
                    aria-invalid={Boolean(
                      form.getFieldState('pixelId', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('pixelId', form.formState).error
                        ? 'pixelId-validation-error'
                        : undefined
                    }
                    id="pixelId"
                    value={pixelId}
                    onChange={(e) => {
                      setPixelId(e.target.value.trim());
                    }}
                    placeholder="123456789012345"
                    className="mt-1 min-h-11 font-mono"
                  />
                  {form.getFieldState('pixelId', form.formState).error && (
                    <p
                      id="pixelId-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('pixelId', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  Numeric Facebook/Meta pixel ID (8-20 digits).
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <div>
              <h2 className="font-display text-body font-semibold">
                Language Preferences (Intent Recording)
              </h2>
              <p className="mt-1 text-small text-muted-foreground">
                Note: Full page translations are a separate piece of work. This
                list records target audience languages for future localization.
              </p>
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
              {AVAILABLE_LANGUAGES.map((lang) => {
                const isChecked = selectedLanguages.includes(lang.code);
                const isBase = lang.code === 'en';

                return (
                  <div
                    key={lang.code}
                    className="flex items-center gap-2.5 rounded-control border border-line bg-paper/60 p-3"
                  >
                    <Checkbox
                      id={`lang-${lang.code}`}
                      checked={isChecked}
                      disabled={isBase}
                      onCheckedChange={() => toggleLanguage(lang.code)}
                    />
                    <Label
                      htmlFor={`lang-${lang.code}`}
                      className={`cursor-pointer text-small ${isBase ? 'font-semibold' : ''}`}
                    >
                      {lang.label} {isBase && '(Primary)'}
                    </Label>
                  </div>
                );
              })}
            </div>
          </Card>

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            scopeNote="Applies to the public website upon consent acceptance."
          />
        </fieldset>
      </form>
    </div>
  );
}

export default function TrackingSettingsPage() {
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
  return <TrackingSettingsEditor initialSettings={settingsQuery.data.data} />;
}
