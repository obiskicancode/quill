'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { WorkedCancellationExample } from '@/components/admin/settings/WorkedCancellationExample';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAdminSettings,
  useSaveAdminSettings,
} from '@/hooks/services/admin/use-settings';
import { cancellationSettingsDefaults } from '@/lib/forms/settings-defaults';
import { bpsToPercentage, percentageToBps } from '@/lib/rate-resolution';
import { CANCELLATION_PRESETS } from '@/lib/settings/worked-examples';
import { CancellationSettingsFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  CancellationSettingsFormInput,
  CancellationSettingsFormOutput,
} from '@/types/settings-admin.types';

function CancellationSettingsEditor({
  initialSettings,
}: {
  initialSettings: AdminSettingsData;
}) {
  const form = useForm<
    CancellationSettingsFormInput,
    unknown,
    CancellationSettingsFormOutput
  >({
    resolver: zodResolver(CancellationSettingsFormSchema),
    defaultValues: cancellationSettingsDefaults(initialSettings),
  });

  const saveAdminSettingsMutation = useSaveAdminSettings();

  const router = useRouter();

  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );

  const policyType =
    useWatch({ control: form.control, name: 'policyType' }) ?? 'moderate';
  function setPolicyType(value: CancellationSettingsFormInput['policyType']) {
    form.setValue('policyType', value, { shouldDirty: true });
  }
  const freeHours =
    useWatch({ control: form.control, name: 'freeHours' }) ?? 48;
  function setFreeHours(value: CancellationSettingsFormInput['freeHours']) {
    form.setValue('freeHours', value, { shouldDirty: true });
  }
  const refundPercent =
    useWatch({ control: form.control, name: 'refundPercent' }) ?? 0;
  function setRefundPercent(
    value: CancellationSettingsFormInput['refundPercent'],
  ) {
    form.setValue('refundPercent', value, { shouldDirty: true });
  }
  const refundTimeline =
    useWatch({ control: form.control, name: 'refundTimeline' }) ??
    'Refunds are processed within 5-10 business days.';
  function setRefundTimeline(
    value: CancellationSettingsFormInput['refundTimeline'],
  ) {
    form.setValue('refundTimeline', value, { shouldDirty: true });
  }
  const refundPolicyText =
    useWatch({ control: form.control, name: 'refundPolicyText' }) ?? '';
  function setRefundPolicyText(
    value: CancellationSettingsFormInput['refundPolicyText'],
  ) {
    form.setValue('refundPolicyText', value, { shouldDirty: true });
  }
  const noShowPolicy =
    useWatch({ control: form.control, name: 'noShowPolicy' }) ??
    'No-shows are charged 100% of the total reservation cost.';
  function setNoShowPolicy(
    value: CancellationSettingsFormInput['noShowPolicy'],
  ) {
    form.setValue('noShowPolicy', value, { shouldDirty: true });
  }

  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  function handleSelectPreset(
    preset: 'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom',
  ) {
    setPolicyType(preset);

    if (preset !== 'custom') {
      const config = CANCELLATION_PRESETS[preset];
      setFreeHours(config.freeCancellationHours);
      setRefundPercent(bpsToPercentage(config.refundBpsAfterWindow));
    }
  }

  function handleValueChange(
    field: 'freeHours' | 'refundPercent',
    val: number,
  ) {
    if (field === 'freeHours') setFreeHours(val);
    if (field === 'refundPercent') setRefundPercent(val);

    // Editing values switches policy type to custom
    setPolicyType('custom');
  }

  async function submitSettings(values: CancellationSettingsFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'cancellation',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'Cancellation policy saved', type: 'success' });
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

  const refundBpsAfterWindow = percentageToBps(Number(refundPercent));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cancellation Policy Settings"
        description="Cancellation presets, refund windows, no-show rules and live simulation."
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
              Policy Structure &amp; Windows
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="policyPresetSelect">
                  Cancellation Policy Type
                </Label>
                <>
                  <Controller
                    control={form.control}
                    name="policyType"
                    render={({ field }) => (
                      <Select
                        value={policyType}
                        onValueChange={(val) =>
                          handleSelectPreset(
                            val as
                              | 'flexible'
                              | 'moderate'
                              | 'strict'
                              | 'non_refundable'
                              | 'custom',
                          )
                        }
                      >
                        <SelectTrigger
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="policyPresetSelect"
                          className="mt-1 min-h-11"
                        >
                          <SelectValue placeholder="Select policy type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="flexible">
                            Flexible (24h free window)
                          </SelectItem>
                          <SelectItem value="moderate">
                            Moderate (72h free window)
                          </SelectItem>
                          <SelectItem value="strict">
                            Strict (168h / 7 days free)
                          </SelectItem>
                          <SelectItem value="non_refundable">
                            Non-Refundable (0% refund)
                          </SelectItem>
                          <SelectItem value="custom">Custom Policy</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.getFieldState('policyType', form.formState).error && (
                    <p
                      id="page-policyType-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('policyType', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="freeHoursInput">
                  Free Cancellation Window (Hours)
                </Label>
                <>
                  <Input
                    {...form.register('freeHours')}
                    aria-invalid={Boolean(
                      form.getFieldState('freeHours', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('freeHours', form.formState).error
                        ? 'freeHoursInput-validation-error'
                        : undefined
                    }
                    id="freeHoursInput"
                    type="number"
                    min={0}
                    max={720}
                    value={freeHours}
                    onChange={(e) =>
                      handleValueChange('freeHours', Number(e.target.value))
                    }
                    className="mt-1 min-h-11 font-mono"
                    disabled={policyType === 'non_refundable'}
                  />
                  {form.getFieldState('freeHours', form.formState).error && (
                    <p
                      id="freeHoursInput-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('freeHours', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  Hours before 14:00 check-in. Example: 48h = 2 days before
                  arrival.
                </p>
              </div>

              <div>
                <Label htmlFor="refundPercentInput">
                  Refund After Window Closes (%)
                </Label>
                <div className="relative mt-1">
                  <>
                    <Input
                      {...form.register('refundPercent')}
                      aria-invalid={Boolean(
                        form.getFieldState('refundPercent', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('refundPercent', form.formState)
                          .error
                          ? 'refundPercentInput-validation-error'
                          : undefined
                      }
                      id="refundPercentInput"
                      type="number"
                      min={0}
                      max={100}
                      value={refundPercent}
                      onChange={(e) =>
                        handleValueChange(
                          'refundPercent',
                          Number(e.target.value),
                        )
                      }
                      className="min-h-11 pr-8 font-mono"
                      disabled={policyType === 'non_refundable'}
                    />
                    {form.getFieldState('refundPercent', form.formState)
                      .error && (
                      <p
                        id="refundPercentInput-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('refundPercent', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                  <span className="pointer-events-none absolute top-3 right-3 text-small text-muted-foreground">
                    %
                  </span>
                </div>
                <p className="mt-1 text-caption text-muted-foreground">
                  Percentage of total stay refunded if cancelled after deadline.
                </p>
              </div>

              <div className="grid gap-4 pt-2 sm:col-span-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="refundTimeline">
                    Refund Processing Timeline
                  </Label>
                  <>
                    <Input
                      {...form.register('refundTimeline')}
                      aria-invalid={Boolean(
                        form.getFieldState('refundTimeline', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('refundTimeline', form.formState)
                          .error
                          ? 'refundTimeline-validation-error'
                          : undefined
                      }
                      id="refundTimeline"
                      value={refundTimeline}
                      onChange={(e) => {
                        setRefundTimeline(e.target.value);
                      }}
                      placeholder="Refunds are processed within 5-10 business days."
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState('refundTimeline', form.formState)
                      .error && (
                      <p
                        id="refundTimeline-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('refundTimeline', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div>
                  <Label htmlFor="noShowPolicy">No-Show Policy Text</Label>
                  <>
                    <Input
                      {...form.register('noShowPolicy')}
                      aria-invalid={Boolean(
                        form.getFieldState('noShowPolicy', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('noShowPolicy', form.formState).error
                          ? 'noShowPolicy-validation-error'
                          : undefined
                      }
                      id="noShowPolicy"
                      value={noShowPolicy}
                      onChange={(e) => {
                        setNoShowPolicy(e.target.value);
                      }}
                      placeholder="No-shows are charged 100% of the total booking cost."
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState('noShowPolicy', form.formState)
                      .error && (
                      <p
                        id="noShowPolicy-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('noShowPolicy', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div className="sm:col-span-2">
                  <Label htmlFor="refundPolicyText">
                    Custom Guest Policy Disclosure Text (Optional)
                  </Label>
                  <>
                    <Textarea
                      {...form.register('refundPolicyText')}
                      aria-invalid={Boolean(
                        form.getFieldState('refundPolicyText', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('refundPolicyText', form.formState)
                          .error
                          ? 'refundPolicyText-validation-error'
                          : undefined
                      }
                      id="refundPolicyText"
                      rows={3}
                      value={refundPolicyText}
                      onChange={(e) => {
                        setRefundPolicyText(e.target.value);
                      }}
                      placeholder="Additional written policy terms shown on checkout and booking vouchers."
                      className="mt-1"
                    />
                    {form.getFieldState('refundPolicyText', form.formState)
                      .error && (
                      <p
                        id="refundPolicyText-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('refundPolicyText', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                  <p className="mt-1 text-caption text-muted-foreground">
                    The system will warn you if this text contradicts the
                    structured numbers above.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <WorkedCancellationExample
            policyType={policyType}
            freeCancellationHours={freeHours}
            refundBpsAfterWindow={refundBpsAfterWindow}
            policyText={refundPolicyText}
          />

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            scopeNote="Applies to new bookings only. Each booking keeps a permanent snapshot of the policy it was made under."
          />
        </fieldset>
      </form>
    </div>
  );
}

export default function CancellationSettingsPage() {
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
  return (
    <CancellationSettingsEditor initialSettings={settingsQuery.data.data} />
  );
}
