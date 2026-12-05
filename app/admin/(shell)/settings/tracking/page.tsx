'use client';

import { useRouter } from 'next/navigation';
import { Cookie } from 'lucide-react';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';

const AVAILABLE_LANGUAGES = [
  { code: 'en', label: 'English (Default)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'zh', label: 'Chinese (Simplified)' },
  { code: 'ar', label: 'Arabic (العربية)' },
];

export default function TrackingSettingsPage() {
  const router = useRouter();

  const [initialVersion, setInitialVersion] = useState<string | null>(null);

  const [gaId, setGaId] = useState('');
  const [pixelId, setPixelId] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['en']);

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await adminService.getAdminSettings();
        const data = res;
        if (data.data?.settings) {
          const s = data.data.settings;
          const analytics =
            (s.analytics as {
              googleAnalyticsId?: string;
              metaPixelId?: string;
            }) || {};
          setGaId(analytics.googleAnalyticsId || '');
          setPixelId(analytics.metaPixelId || '');

          const siteConfig =
            (s.siteConfig as { targetLanguages?: string[] }) || {};
          setSelectedLanguages(siteConfig.targetLanguages || ['en']);
          setInitialVersion(s.updatedAt);
        }
      } catch (error) {
        if (error instanceof ServiceError && error.status === 409)
          setStaleError(error.message);
        toast.add({
          title: 'Error',
          description:
            error instanceof Error
              ? error.message
              : 'Failed to load tracking settings.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  function toggleLanguage(code: string) {
    if (code === 'en') return; // English is mandatory base
    setSelectedLanguages((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
    setIsDirty(true);
  }

  async function handleSave() {
    // Validate GA pattern
    if (gaId && !/^G-[A-Z0-9]+$/.test(gaId)) {
      toast.add({
        title: 'Invalid GA ID',
        description:
          'Google Analytics ID must match pattern G-XXXXXXXX (e.g. G-ABC123XYZ).',
        type: 'error',
      });
      return;
    }

    // Validate Meta Pixel ID
    if (pixelId && !/^\d{8,20}$/.test(pixelId)) {
      toast.add({
        title: 'Invalid Meta Pixel ID',
        description: 'Meta Pixel ID must be numeric (8 to 20 digits).',
        type: 'error',
      });
      return;
    }

    setIsSaving(true);
    setStaleError(null);

    try {
      const res = await adminService.saveAdminSettings(
        'tracking',
        {
          version: initialVersion,
          googleAnalyticsId: gaId || null,
          metaPixelId: pixelId || null,
          targetLanguages: selectedLanguages,
        },
        initialVersion,
      );

      const data = res;

      toast.add({ title: 'Tracking settings saved', type: 'success' });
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
        Loading tracking settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tracking & Language Settings"
        description="Analytics tags, Meta pixel IDs, cookie consent behavior and language intent."
      />

      <SettingsNav />

      {/* Consent Privacy Notice */}
      <div className="flex items-start gap-3 rounded-card border border-line bg-card p-4 shadow-xs">
        <Cookie className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <p className="text-small text-muted-foreground">
          <strong className="text-ink">Privacy &amp; Cookie Consent:</strong>{' '}
          Google Analytics and the Meta Pixel only load on public guest browsers
          after the visitor explicitly accepts analytics cookies via the cookie
          consent banner.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-6"
      >
        {/* Measurement Tags */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Web Measurement &amp; Pixels
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="gaId">Google Analytics 4 Measurement ID</Label>
              <Input
                id="gaId"
                value={gaId}
                onChange={(e) => {
                  setGaId(e.target.value.trim().toUpperCase());
                  setIsDirty(true);
                }}
                placeholder="G-XXXXXXXXXX"
                className="mt-1 min-h-11 font-mono uppercase"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Format: G- followed by letters and numbers.
              </p>
            </div>

            <div>
              <Label htmlFor="pixelId">Meta Pixel ID (Facebook)</Label>
              <Input
                id="pixelId"
                value={pixelId}
                onChange={(e) => {
                  setPixelId(e.target.value.trim());
                  setIsDirty(true);
                }}
                placeholder="123456789012345"
                className="mt-1 min-h-11 font-mono"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Numeric Facebook/Meta pixel ID (8-20 digits).
              </p>
            </div>
          </div>
        </Card>

        {/* Language Intent */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <div>
            <h2 className="font-display text-base font-semibold">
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

        {/* Save Bar */}
        <SaveBar
          isDirty={isDirty}
          isSaving={isSaving}
          staleError={staleError}
          onSave={handleSave}
          onReviewStale={() => window.location.reload()}
          scopeNote="Applies to the public website upon consent acceptance."
        />
      </form>
    </div>
  );
}
