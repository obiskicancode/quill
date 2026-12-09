'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Info, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAdminSettings,
  useSaveAdminSettings,
} from '@/hooks/services/admin/use-settings';
import { stayRulesDefaults } from '@/lib/forms/settings-defaults';
import { StayRulesFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  StayRulesFormInput,
  StayRulesFormOutput,
} from '@/types/settings-admin.types';

const COMMON_TIMEZONES = [
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Nairobi',
  'Africa/Johannesburg',
  'Africa/Cairo',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'Asia/Dubai',
  'UTC',
];

function StayRulesEditor({
  initialSettings,
}: {
  initialSettings: AdminSettingsData;
}) {
  const form = useForm<StayRulesFormInput, unknown, StayRulesFormOutput>({
    resolver: zodResolver(StayRulesFormSchema),
    defaultValues: stayRulesDefaults(initialSettings),
  });

  const saveAdminSettingsMutation = useSaveAdminSettings();

  const [originalTimezone, setOriginalTimezone] = useState(
    initialSettings.settings.timezone || 'Africa/Lagos',
  );
  const router = useRouter();

  const settings = useWatch({ control: form.control, name: 'settings' });

  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );

  const houseRules =
    useWatch({ control: form.control, name: 'houseRules' }) ?? [];
  function setHouseRules(
    next:
      | StayRulesFormInput['houseRules']
      | ((
          previous: StayRulesFormInput['houseRules'],
        ) => StayRulesFormInput['houseRules']),
  ) {
    form.setValue(
      'houseRules',
      typeof next === 'function' ? next(form.getValues('houseRules')) : next,
      { shouldDirty: true },
    );
  }
  const [newRule, setNewRule] = useState('');

  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  const [tzModalOpen, setTzModalOpen] = useState(false);
  const [pendingTz, setPendingTz] = useState<string | null>(null);

  function updateField<K extends keyof StayRulesFormInput['settings']>(
    key: K,
    value: StayRulesFormInput['settings'][K],
  ) {
    form.setValue(
      'settings',
      { ...form.getValues('settings'), [key]: value },
      { shouldDirty: true },
    );
    setStaleError(null);
  }

  function handleTimezoneChange(tz: string) {
    if (tz === originalTimezone) {
      updateField('timezone', tz);
      return;
    }
    setPendingTz(tz);
    setTzModalOpen(true);
  }

  function confirmTimezone() {
    if (pendingTz) {
      updateField('timezone', pendingTz);
    }
    setTzModalOpen(false);
    setPendingTz(null);
  }

  function addHouseRule() {
    if (!newRule.trim()) return;
    setHouseRules((prev) => [...prev, newRule.trim()]);
    setNewRule('');
  }

  function removeHouseRule(index: number) {
    setHouseRules((prev) => prev.filter((_, i) => i !== index));
  }

  async function submitSettings(values: StayRulesFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'stay-rules',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'Stay rules saved', type: 'success' });
      form.reset(form.getValues());
      setOriginalTimezone(settings.timezone || 'Africa/Lagos');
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
        title="Stay Rules & Policies"
        description="Check-in/out windows, booking limits, property timezone and guest house rules."
      />

      <SettingsNav />
      <div role="alert">
        {Object.keys(form.formState.errors).length > 0 &&
          'Please check the highlighted fields below.'}
      </div>

      <div className="flex items-start gap-3 rounded-card border border-line bg-card p-4 shadow-xs">
        <Info className="mt-0.5 size-5 shrink-0 text-brand-ink" aria-hidden />
        <p className="text-small text-muted-foreground">
          <strong className="text-ink">Staff Override Policy:</strong> Booking
          window limits, minimum/maximum nights, and same-day cut-off times
          apply strictly to online guest bookings. Authorized staff members can
          override these limits on the front desk when creating manual
          reservations.
        </p>
      </div>

      <form noValidate onSubmit={handleSave} className="space-y-6">
        <fieldset disabled={isSaving} className="contents">
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Timezone &amp; Operational Hours
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="timezoneSelect">Property Timezone *</Label>
                <>
                  <Controller
                    control={form.control}
                    name="settings.timezone"
                    render={({ field }) => (
                      <Select
                        value={settings.timezone || 'Africa/Lagos'}
                        onValueChange={(val) =>
                          val && handleTimezoneChange(val)
                        }
                      >
                        <SelectTrigger
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="timezoneSelect"
                          className="mt-1 min-h-11"
                        >
                          <SelectValue placeholder="Select timezone" />
                        </SelectTrigger>
                        <SelectContent>
                          {COMMON_TIMEZONES.map((tz) => (
                            <SelectItem key={tz} value={tz}>
                              {tz}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.getFieldState('settings.timezone', form.formState)
                    .error && (
                    <p
                      id="page-settings-timezone-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.timezone', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="checkInTime">Check-In Time (HH:MM) *</Label>
                <>
                  <Input
                    {...form.register('settings.checkInTime')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.checkInTime', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.checkInTime', form.formState)
                        .error
                        ? 'checkInTime-validation-error'
                        : undefined
                    }
                    id="checkInTime"
                    type="time"
                    value={settings.checkInTime || '14:00'}
                    onChange={(e) => updateField('checkInTime', e.target.value)}
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.checkInTime', form.formState)
                    .error && (
                    <p
                      id="checkInTime-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.checkInTime',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="checkOutTime">Check-Out Time (HH:MM) *</Label>
                <>
                  <Input
                    {...form.register('settings.checkOutTime')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.checkOutTime',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.checkOutTime',
                        form.formState,
                      ).error
                        ? 'checkOutTime-validation-error'
                        : undefined
                    }
                    id="checkOutTime"
                    type="time"
                    value={settings.checkOutTime || '12:00'}
                    onChange={(e) =>
                      updateField('checkOutTime', e.target.value)
                    }
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.checkOutTime', form.formState)
                    .error && (
                    <p
                      id="checkOutTime-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.checkOutTime',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="grid gap-4 pt-2 sm:col-span-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="earlyCheckinPolicy">
                    Early Check-In Policy
                  </Label>
                  <>
                    <Input
                      {...form.register('settings.earlyCheckinPolicy')}
                      aria-invalid={Boolean(
                        form.getFieldState(
                          'settings.earlyCheckinPolicy',
                          form.formState,
                        ).error,
                      )}
                      aria-describedby={
                        form.getFieldState(
                          'settings.earlyCheckinPolicy',
                          form.formState,
                        ).error
                          ? 'earlyCheckinPolicy-validation-error'
                          : undefined
                      }
                      id="earlyCheckinPolicy"
                      value={settings.earlyCheckinPolicy || ''}
                      onChange={(e) =>
                        updateField('earlyCheckinPolicy', e.target.value)
                      }
                      placeholder="Subject to availability. Early check-in before 10:00 carries a 50% night charge."
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState(
                      'settings.earlyCheckinPolicy',
                      form.formState,
                    ).error && (
                      <p
                        id="earlyCheckinPolicy-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState(
                            'settings.earlyCheckinPolicy',
                            form.formState,
                          ).error?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div>
                  <Label htmlFor="lateCheckoutPolicy">
                    Late Check-Out Policy
                  </Label>
                  <>
                    <Input
                      {...form.register('settings.lateCheckoutPolicy')}
                      aria-invalid={Boolean(
                        form.getFieldState(
                          'settings.lateCheckoutPolicy',
                          form.formState,
                        ).error,
                      )}
                      aria-describedby={
                        form.getFieldState(
                          'settings.lateCheckoutPolicy',
                          form.formState,
                        ).error
                          ? 'lateCheckoutPolicy-validation-error'
                          : undefined
                      }
                      id="lateCheckoutPolicy"
                      value={settings.lateCheckoutPolicy || ''}
                      onChange={(e) =>
                        updateField('lateCheckoutPolicy', e.target.value)
                      }
                      placeholder="Complimentary up to 13:00 upon request. Late check-out after 14:00 is charged."
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState(
                      'settings.lateCheckoutPolicy',
                      form.formState,
                    ).error && (
                      <p
                        id="lateCheckoutPolicy-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState(
                            'settings.lateCheckoutPolicy',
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
              Guest Booking Limits
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label htmlFor="minNights">Minimum Nights *</Label>
                <>
                  <Input
                    {...form.register('settings.minNights')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.minNights', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.minNights', form.formState)
                        .error
                        ? 'minNights-validation-error'
                        : undefined
                    }
                    id="minNights"
                    type="number"
                    min={1}
                    max={365}
                    value={settings.minNights ?? 1}
                    onChange={(e) =>
                      updateField('minNights', Number(e.target.value))
                    }
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.minNights', form.formState)
                    .error && (
                    <p
                      id="minNights-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.minNights', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="maxNights">Maximum Nights *</Label>
                <>
                  <Input
                    {...form.register('settings.maxNights')}
                    aria-invalid={Boolean(
                      form.getFieldState('settings.maxNights', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('settings.maxNights', form.formState)
                        .error
                        ? 'maxNights-validation-error'
                        : undefined
                    }
                    id="maxNights"
                    type="number"
                    min={1}
                    max={365}
                    value={settings.maxNights ?? 30}
                    onChange={(e) =>
                      updateField('maxNights', Number(e.target.value))
                    }
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.maxNights', form.formState)
                    .error && (
                    <p
                      id="maxNights-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('settings.maxNights', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="advanceDays">Max Advance Booking (Days)</Label>
                <>
                  <Input
                    {...form.register('settings.maxAdvanceBookingDays')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.maxAdvanceBookingDays',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.maxAdvanceBookingDays',
                        form.formState,
                      ).error
                        ? 'advanceDays-validation-error'
                        : undefined
                    }
                    id="advanceDays"
                    type="number"
                    min={1}
                    max={730}
                    value={settings.maxAdvanceBookingDays ?? 365}
                    onChange={(e) =>
                      updateField(
                        'maxAdvanceBookingDays',
                        Number(e.target.value),
                      )
                    }
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState(
                    'settings.maxAdvanceBookingDays',
                    form.formState,
                  ).error && (
                    <p
                      id="advanceDays-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.maxAdvanceBookingDays',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="sameDayCutoff">Same-Day Cut-off Time</Label>
                <>
                  <Input
                    {...form.register('settings.sameDayCutoff')}
                    aria-invalid={Boolean(
                      form.getFieldState(
                        'settings.sameDayCutoff',
                        form.formState,
                      ).error,
                    )}
                    aria-describedby={
                      form.getFieldState(
                        'settings.sameDayCutoff',
                        form.formState,
                      ).error
                        ? 'sameDayCutoff-validation-error'
                        : undefined
                    }
                    id="sameDayCutoff"
                    type="time"
                    value={settings.sameDayCutoff || '18:00'}
                    onChange={(e) =>
                      updateField('sameDayCutoff', e.target.value)
                    }
                    className="mt-1 min-h-11"
                    required
                  />
                  {form.getFieldState('settings.sameDayCutoff', form.formState)
                    .error && (
                    <p
                      id="sameDayCutoff-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.sameDayCutoff',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  Online booking for today closes at this hour.
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Guest Rules &amp; Verification
            </h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div>
                  <Label
                    htmlFor="childrenSwitch"
                    className="text-small font-semibold"
                  >
                    Children Allowed
                  </Label>
                  <p className="text-caption text-muted-foreground">
                    Permit children and infants to stay with families.
                  </p>
                </div>
                <>
                  <Controller
                    control={form.control}
                    name="settings.childrenAllowed"
                    render={({ field }) => (
                      <Switch
                        ref={field.ref}
                        onBlur={field.onBlur}
                        id="childrenSwitch"
                        checked={settings.childrenAllowed ?? true}
                        onCheckedChange={(val) =>
                          updateField('childrenAllowed', val)
                        }
                      />
                    )}
                  />
                  {form.getFieldState(
                    'settings.childrenAllowed',
                    form.formState,
                  ).error && (
                    <p
                      id="childrenSwitch-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.childrenAllowed',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="flex items-center justify-between border-b border-line pb-3">
                <div>
                  <Label
                    htmlFor="petsSwitch"
                    className="text-small font-semibold"
                  >
                    Pets Allowed
                  </Label>
                  <p className="text-caption text-muted-foreground">
                    Allow domestic pets inside suites or designated rooms.
                  </p>
                </div>
                <>
                  <Controller
                    control={form.control}
                    name="settings.petsAllowed"
                    render={({ field }) => (
                      <Switch
                        ref={field.ref}
                        onBlur={field.onBlur}
                        id="petsSwitch"
                        checked={settings.petsAllowed ?? false}
                        onCheckedChange={(val) =>
                          updateField('petsAllowed', val)
                        }
                      />
                    )}
                  />
                  {form.getFieldState('settings.petsAllowed', form.formState)
                    .error && (
                    <p
                      id="petsSwitch-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.petsAllowed',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="flex items-center justify-between border-b border-line pb-3">
                <div>
                  <Label
                    htmlFor="idSwitch"
                    className="text-small font-semibold"
                  >
                    Government ID Required at Check-in
                  </Label>
                  <p className="text-caption text-muted-foreground">
                    Enforce valid passport, NIMC slip or driver license
                    presentation on arrival.
                  </p>
                </div>
                <>
                  <Controller
                    control={form.control}
                    name="settings.idRequiredAtCheckIn"
                    render={({ field }) => (
                      <Switch
                        ref={field.ref}
                        onBlur={field.onBlur}
                        id="idSwitch"
                        checked={settings.idRequiredAtCheckIn ?? true}
                        onCheckedChange={(val) =>
                          updateField('idRequiredAtCheckIn', val)
                        }
                      />
                    )}
                  />
                  {form.getFieldState(
                    'settings.idRequiredAtCheckIn',
                    form.formState,
                  ).error && (
                    <p
                      id="idSwitch-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.idRequiredAtCheckIn',
                          form.formState,
                        ).error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="smokingSelect">Smoking Policy</Label>
                <>
                  <Controller
                    control={form.control}
                    name="settings.smokingPolicy"
                    render={({ field }) => (
                      <Select
                        value={settings.smokingPolicy || 'non_smoking'}
                        onValueChange={(val) =>
                          val && updateField('smokingPolicy', val)
                        }
                      >
                        <SelectTrigger
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="smokingSelect"
                          className="mt-1 min-h-11 max-w-sm"
                        >
                          <SelectValue placeholder="Select smoking policy" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="non_smoking">
                            100% Non-Smoking Property
                          </SelectItem>
                          <SelectItem value="designated_areas">
                            Designated Outdoor Areas Only
                          </SelectItem>
                          <SelectItem value="permitted">
                            Permitted in Smoking Suites
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.getFieldState('settings.smokingPolicy', form.formState)
                    .error && (
                    <p
                      id="page-settings-smokingPolicy-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState(
                          'settings.smokingPolicy',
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
                  House Rules
                </h2>
                <p className="text-small text-muted-foreground">
                  Displayed to guests during checkout and in confirmation
                  emails.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {houseRules.map((rule, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-control border border-line bg-paper/60 p-3 text-small"
                >
                  <span>{rule}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    onClick={() => removeHouseRule(idx)}
                    className="inline-flex size-8 items-center justify-center rounded-control text-destructive hover:bg-destructive/10"
                    aria-label="Remove rule"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Input
                value={newRule}
                onChange={(e) => setNewRule(e.target.value)}
                placeholder="e.g. Quiet hours from 22:00 to 07:00"
                className="min-h-11"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addHouseRule();
                  }
                }}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={addHouseRule}
                className="min-h-11"
              >
                <Plus className="mr-1.5 size-4" /> Add Rule
              </Button>
            </div>
          </Card>

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            scopeNote="Applies to new guest quotes and bookings. Existing bookings retain their original rules."
          />
        </fieldset>
      </form>

      <Dialog open={tzModalOpen} onOpenChange={setTzModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 grid size-10 place-items-center rounded-full bg-warning/10 text-warning">
              <AlertTriangle className="size-5" />
            </div>
            <DialogTitle>Confirm Timezone Change</DialogTitle>
            <DialogDescription>
              Changing the hotel timezone from{' '}
              <strong>{originalTimezone}</strong> to{' '}
              <strong>{pendingTz}</strong> will shift booking cut-offs, daily
              revenue reports, and night-audit reconciliations.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1 rounded-control border-line bg-paper p-3 text-caption text-muted-foreground">
            <p>
              <strong>Example shift:</strong>
            </p>
            <p>
              Same-day cut-off at 18:00 will now close according to {pendingTz}{' '}
              wall clock time instead of {originalTimezone}.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTzModalOpen(false)}
            >
              Keep {originalTimezone}
            </Button>
            <Button type="button" onClick={confirmTimezone}>
              Confirm Timezone Change
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function StayRulesPage() {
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
  return <StayRulesEditor initialSettings={settingsQuery.data.data} />;
}
