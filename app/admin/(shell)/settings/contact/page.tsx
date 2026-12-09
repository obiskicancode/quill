'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { SocialLinksManager } from '@/components/admin/settings/SocialLinksManager';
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
  useSocialLinks,
} from '@/hooks/services/admin/use-settings';
import { contactSettingsDefaults } from '@/lib/forms/settings-defaults';
import { normalizePhone } from '@/schemas/checkout.schema';
import { ContactSettingsFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  ContactSettingsFormInput,
  ContactSettingsFormOutput,
} from '@/types/settings-admin.types';

function ContactSettingsEditor({
  initialSettings,
}: {
  initialSettings: AdminSettingsData;
}) {
  const form = useForm<
    ContactSettingsFormInput,
    unknown,
    ContactSettingsFormOutput
  >({
    resolver: zodResolver(ContactSettingsFormSchema),
    defaultValues: contactSettingsDefaults(initialSettings),
  });

  const socialQuery = useSocialLinks();
  const saveAdminSettingsMutation = useSaveAdminSettings();

  const router = useRouter();

  const settings = useWatch({ control: form.control, name: 'settings' });

  const socialLinks = socialQuery.data?.data ?? [];
  const publicPhones = useWatch({
    control: form.control,
    name: 'publicPhones',
  });
  function setPublicPhones(
    next: string[] | ((previous: string[]) => string[]),
  ) {
    form.setValue(
      'publicPhones',
      typeof next === 'function' ? next(form.getValues('publicPhones')) : next,
      { shouldDirty: true },
    );
  }
  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );
  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  async function refreshSocialLinks() {
    await socialQuery.refetch();
  }

  function updateField<K extends keyof ContactSettingsFormInput['settings']>(
    key: K,
    value: ContactSettingsFormInput['settings'][K],
  ) {
    form.setValue(
      'settings',
      { ...form.getValues('settings'), [key]: value },
      { shouldDirty: true },
    );
    setStaleError(null);
  }

  function handleAddPhone() {
    setPublicPhones((prev) => [...prev, '']);
  }

  function handleUpdatePhone(index: number, val: string) {
    setPublicPhones((prev) => {
      const copy = [...prev];
      copy[index] = val;
      return copy;
    });
  }

  function handleRemovePhone(index: number) {
    setPublicPhones((prev) => prev.filter((_, i) => i !== index));
  }

  function handleReorderPhone(index: number, direction: 'up' | 'down') {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= publicPhones.length) return;

    setPublicPhones((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  function testWhatsAppLink() {
    const rawNum = settings.whatsappNumber || '';
    const norm = normalizePhone(rawNum, 'NG');
    if (!norm) {
      toast.add({
        title: ERROR_MESSAGES.INVALID_WHATSAPP_NUMBER,
        description: ERROR_MESSAGES.ENTER_A_VALID_PHONE_NUMBER_FIRST,
        type: 'error',
      });
      return;
    }
    const cleanDigits = norm.replace(/\D/g, '');
    const msg = encodeURIComponent(
      settings.whatsappPrefillMessage ||
        'Hello, I would like to enquire about a room.',
    );
    window.open(`https://wa.me/${cleanDigits}?text=${msg}`, '_blank');
  }

  async function submitSettings(values: ContactSettingsFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'contact',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'Contact details saved', type: 'success' });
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
        title="Contact & Location Settings"
        description="Public guest contact methods, map coordinates, WhatsApp links and social handles."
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
              Location &amp; Address
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="address">Street Address *</Label>
                <>
                  <Input
                    {...form.register('settings.address')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.address', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.address', form.formState)
                        .error
                        ? 'address-validation-error'
                        : undefined
                    }
                    id="address"
                    value={settings.address || ''}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Plot 14 Victoria Island, Off Adeola Odeku Street"
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.address', form.formState)
                    .error && (
                    <p
                      id="address-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.address', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="city">City *</Label>
                <>
                  <Input
                    {...form.register('settings.city')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.city', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.city', form.formState).error
                        ? 'city-validation-error'
                        : undefined
                    }
                    id="city"
                    value={settings.city || ''}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="Lagos"
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.city', form.formState)
                    .error && (
                    <p
                      id="city-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.city', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="state">State</Label>
                <>
                  <Input
                    {...form.register('settings.state')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.state', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.state', form.formState).error
                        ? 'state-validation-error'
                        : undefined
                    }
                    id="state"
                    value={settings.state || ''}
                    onChange={(e) => updateField('state', e.target.value)}
                    placeholder="Lagos State"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.state', form.formState)
                    .error && (
                    <p
                      id="state-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.state', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="country">Country Code (ISO 2-letter) *</Label>
                <>
                  <Input
                    {...form.register('settings.country')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.country', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.country', form.formState)
                        .error
                        ? 'country-validation-error'
                        : undefined
                    }
                    id="country"
                    maxLength={2}
                    value={settings.country || 'NG'}
                    onChange={(e) =>
                      updateField('country', e.target.value.toUpperCase())
                    }
                    placeholder="NG"
                    className="mt-1 min-h-11 font-mono uppercase"
                    required
                  />
                  {form.getFieldState('settings.country', form.formState)
                    .error && (
                    <p
                      id="country-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.country', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="receptionHours">Reception Hours</Label>
                <>
                  <Input
                    {...form.register('settings.receptionHours')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.receptionHours',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.receptionHours',
                        form.formState,
                      ).error
                        ? 'receptionHours-validation-error'
                        : undefined
                    }
                    id="receptionHours"
                    value={settings.receptionHours || ''}
                    onChange={(e) =>
                      updateField('receptionHours', e.target.value)
                    }
                    placeholder="24/7 Front Desk Daily"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.receptionHours', form.formState)
                    .error && (
                    <p
                      id="receptionHours-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.receptionHours',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="latitude">Latitude (Decimal)</Label>
                <>
                  <Input
                    {...form.register('settings.latitude')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.latitude', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.latitude', form.formState)
                        .error
                        ? 'latitude-validation-error'
                        : undefined
                    }
                    id="latitude"
                    type="number"
                    step="0.000001"
                    min={-90}
                    max={90}
                    value={settings.latitude ?? ''}
                    onChange={(e) =>
                      updateField(
                        'latitude',
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                    placeholder="6.428100"
                    className="mt-1 min-h-11 font-mono"
                  />
                  {form.getFieldState('settings.latitude', form.formState)
                    .error && (
                    <p
                      id="latitude-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.latitude', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="longitude">Longitude (Decimal)</Label>
                <>
                  <Input
                    {...form.register('settings.longitude')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.longitude', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.longitude', form.formState)
                        .error
                        ? 'longitude-validation-error'
                        : undefined
                    }
                    id="longitude"
                    type="number"
                    step="0.000001"
                    min={-180}
                    max={180}
                    value={settings.longitude ?? ''}
                    onChange={(e) =>
                      updateField(
                        'longitude',
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                    placeholder="3.421900"
                    className="mt-1 min-h-11 font-mono"
                  />
                  {form.getFieldState('settings.longitude', form.formState)
                    .error && (
                    <p
                      id="longitude-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.longitude', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="googleMapsUrl">Google Maps Link (HTTPS)</Label>
                <>
                  <Input
                    {...form.register('settings.googleMapsUrl')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.googleMapsUrl',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.googleMapsUrl',
                        form.formState,
                      ).error
                        ? 'googleMapsUrl-validation-error'
                        : undefined
                    }
                    id="googleMapsUrl"
                    value={settings.googleMapsUrl || ''}
                    onChange={(e) =>
                      updateField('googleMapsUrl', e.target.value)
                    }
                    placeholder="https://maps.google.com/?q=Quill+Apartments"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('settings.googleMapsUrl', form.formState)
                    .error && (
                    <p
                      id="googleMapsUrl-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.googleMapsUrl',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="googleMapsEmbedUrl">
                  Google Maps Embed URL (HTTPS)
                </Label>
                <>
                  <Input
                    {...form.register('settings.googleMapsEmbedUrl')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.googleMapsEmbedUrl',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.googleMapsEmbedUrl',
                        form.formState,
                      ).error
                        ? 'googleMapsEmbedUrl-validation-error'
                        : undefined
                    }
                    id="googleMapsEmbedUrl"
                    value={settings.googleMapsEmbedUrl || ''}
                    onChange={(e) =>
                      updateField('googleMapsEmbedUrl', e.target.value)
                    }
                    placeholder="https://www.google.com/maps/embed?pb=..."
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState(
                    'settings.googleMapsEmbedUrl',
                    form.formState,
                  ).error && (
                    <p
                      id="googleMapsEmbedUrl-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.googleMapsEmbedUrl',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  Must be hosted on Google Maps or OpenStreetMap.
                </p>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="directionsText">
                  Directions &amp; Landmarks
                </Label>
                <>
                  <Textarea
                    {...form.register('settings.directionsText')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.directionsText',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.directionsText',
                        form.formState,
                      ).error
                        ? 'directionsText-validation-error'
                        : undefined
                    }
                    id="directionsText"
                    rows={2}
                    value={settings.directionsText || ''}
                    onChange={(e) =>
                      updateField('directionsText', e.target.value)
                    }
                    placeholder="Turn right after Eko Hotel roundabout, 3rd building on the left."
                    className="mt-1"
                  />
                  {form.getFieldState('settings.directionsText', form.formState)
                    .error && (
                    <p
                      id="directionsText-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.directionsText',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="nearestAirportNote">Nearest Airport Note</Label>
                <>
                  <Input
                    {...form.register('settings.nearestAirportNote')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.nearestAirportNote',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.nearestAirportNote',
                        form.formState,
                      ).error
                        ? 'nearestAirportNote-validation-error'
                        : undefined
                    }
                    id="nearestAirportNote"
                    value={settings.nearestAirportNote || ''}
                    onChange={(e) =>
                      updateField('nearestAirportNote', e.target.value)
                    }
                    placeholder="Murtala Muhammed International Airport (LOS) - approx. 45 mins drive."
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState(
                    'settings.nearestAirportNote',
                    form.formState,
                  ).error && (
                    <p
                      id="nearestAirportNote-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.nearestAirportNote',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-body font-semibold">
                  Public Phone Numbers
                </h2>
                <p className="text-small text-muted-foreground">
                  Displayed on the website header and footer. Normalised to
                  E.164.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleAddPhone}
                className="min-h-11"
              >
                <Plus className="mr-1.5 size-4" /> Add Phone
              </Button>
            </div>

            <div className="space-y-2">
              {publicPhones.map((phone, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={phone}
                    onChange={(e) => handleUpdatePhone(idx, e.target.value)}
                    placeholder="+234 1 234 5678"
                    className="min-h-11 font-mono"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleReorderPhone(idx, 'up')}
                    className="inline-flex size-11 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5 disabled:opacity-30"
                    aria-label="Move phone up"
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    disabled={idx === publicPhones.length - 1}
                    onClick={() => handleReorderPhone(idx, 'down')}
                    className="inline-flex size-11 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5 disabled:opacity-30"
                    aria-label="Move phone down"
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    onClick={() => handleRemovePhone(idx)}
                    className="inline-flex size-11 items-center justify-center rounded-control text-destructive hover:bg-destructive/10"
                    aria-label="Remove phone"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              {publicPhones.length === 0 && (
                <p className="text-small text-muted-foreground">
                  No public phones added yet.
                </p>
              )}
            </div>

            <div className="space-y-4 border-t border-line pt-4">
              <h3 className="font-display text-small font-semibold tracking-wider text-muted-foreground uppercase">
                WhatsApp Direct
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="whatsappNumber">
                    WhatsApp Business Number
                  </Label>
                  <>
                    <Input
                      {...form.register('settings.whatsappNumber')}
                      aria-invalid={Boolean(
                        form.getFieldState(
                          'settings.whatsappNumber',
                          form.formState,
                        ).error,
                      )}
                      aria-describedby={
                        form.getFieldState(
                          'settings.whatsappNumber',
                          form.formState,
                        ).error
                          ? 'whatsappNumber-validation-error'
                          : undefined
                      }
                      id="whatsappNumber"
                      value={settings.whatsappNumber || ''}
                      onChange={(e) =>
                        updateField('whatsappNumber', e.target.value)
                      }
                      placeholder="+2348012345678"
                      className="mt-1 min-h-11 font-mono"
                    />
                    {form.getFieldState(
                      'settings.whatsappNumber',
                      form.formState,
                    ).error && (
                      <p
                        id="whatsappNumber-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState(
                            'settings.whatsappNumber',
                            form.formState,
                          ).error?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={testWhatsAppLink}
                    className="min-h-11 w-full"
                  >
                    <MessageCircle className="mr-2 size-4 text-success" />
                    Test WhatsApp link
                    <ExternalLink className="ml-1.5 size-3.5" />
                  </Button>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="whatsappPrefillMessage">
                      Pre-filled WhatsApp Message (Max 300 chars)
                    </Label>
                    <span className="text-caption text-muted-foreground">
                      {(settings.whatsappPrefillMessage || '').length} / 300
                    </span>
                  </div>
                  <>
                    <Input
                      {...form.register('settings.whatsappPrefillMessage')}
                      aria-invalid={Boolean(
                        form.getFieldState(
                          'settings.whatsappPrefillMessage',
                          form.formState,
                        ).error,
                      )}
                      aria-describedby={
                        form.getFieldState(
                          'settings.whatsappPrefillMessage',
                          form.formState,
                        ).error
                          ? 'whatsappPrefillMessage-validation-error'
                          : undefined
                      }
                      id="whatsappPrefillMessage"
                      value={settings.whatsappPrefillMessage || ''}
                      onChange={(e) =>
                        updateField(
                          'whatsappPrefillMessage',
                          e.target.value.slice(0, 300),
                        )
                      }
                      placeholder="Hello, I would like to enquire about a room at Quill Apartments."
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState(
                      'settings.whatsappPrefillMessage',
                      form.formState,
                    ).error && (
                      <p
                        id="whatsappPrefillMessage-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState(
                            'settings.whatsappPrefillMessage',
                            form.formState,
                          ).error?.message
                        }
                      </p>
                    )}
                  </>
                </div>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Email Addresses
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="publicEmail">Public Guest Email *</Label>
                <>
                  <Input
                    {...form.register('settings.publicEmail')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.publicEmail', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.publicEmail', form.formState)
                        .error
                        ? 'publicEmail-validation-error'
                        : undefined
                    }
                    id="publicEmail"
                    type="email"
                    value={settings.publicEmail || ''}
                    onChange={(e) => updateField('publicEmail', e.target.value)}
                    placeholder="info@quillapartments.com"
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.publicEmail', form.formState)
                    .error && (
                    <p
                      id="publicEmail-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.publicEmail',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="contactRecipient">
                  Contact Form Recipient Email *
                </Label>
                <>
                  <Input
                    {...form.register('settings.contactFormRecipient')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.contactFormRecipient',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.contactFormRecipient',
                        form.formState,
                      ).error
                        ? 'contactRecipient-validation-error'
                        : undefined
                    }
                    id="contactRecipient"
                    type="email"
                    value={settings.contactFormRecipient || ''}
                    onChange={(e) =>
                      updateField('contactFormRecipient', e.target.value)
                    }
                    placeholder="enquiries@quillapartments.com"
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState(
                    'settings.contactFormRecipient',
                    form.formState,
                  ).error && (
                    <p
                      id="contactRecipient-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.contactFormRecipient',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </div>
          </Card>

          <Card className="rounded-card border-line bg-card p-5 shadow-xs">
            <SocialLinksManager
              links={socialLinks}
              onRefresh={refreshSocialLinks}
            />
          </Card>

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            scopeNote="Applies immediately to public website contact sections and booking confirmation vouchers."
          />
        </fieldset>
      </form>
    </div>
  );
}

export default function ContactSettingsPage() {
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
  return <ContactSettingsEditor initialSettings={settingsQuery.data.data} />;
}
