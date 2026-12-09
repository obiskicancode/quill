'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { WorkedPricingExample } from '@/components/admin/settings/WorkedPricingExample';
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
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAdminSettings,
  useSaveAdminSettings,
} from '@/hooks/services/admin/use-settings';
import { pricingSettingsDefaults } from '@/lib/forms/settings-defaults';
import { nairaToMinor, percentageToBps } from '@/lib/rate-resolution';
import { PricingSettingsFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  PricingSettingsFormInput,
  PricingSettingsFormOutput,
} from '@/types/settings-admin.types';

function PricingSettingsEditor({
  initialSettings,
}: {
  initialSettings: AdminSettingsData;
}) {
  const form = useForm<
    PricingSettingsFormInput,
    unknown,
    PricingSettingsFormOutput
  >({
    resolver: zodResolver(PricingSettingsFormSchema),
    defaultValues: pricingSettingsDefaults(initialSettings),
  });

  const saveAdminSettingsMutation = useSaveAdminSettings();

  const settings = initialSettings.settings;
  const router = useRouter();

  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );

  // Form states in user-friendly units
  const taxPercent =
    useWatch({ control: form.control, name: 'taxPercent' }) ?? 7.5;
  function setTaxPercent(value: PricingSettingsFormInput['taxPercent']) {
    form.setValue('taxPercent', value, { shouldDirty: true });
  }
  const serviceChargePercent =
    useWatch({ control: form.control, name: 'serviceChargePercent' }) ?? 0;
  function setServiceChargePercent(
    value: PricingSettingsFormInput['serviceChargePercent'],
  ) {
    form.setValue('serviceChargePercent', value, { shouldDirty: true });
  }
  const priceIncludesTax =
    useWatch({ control: form.control, name: 'priceIncludesTax' }) ?? false;
  function setPriceIncludesTax(
    value: PricingSettingsFormInput['priceIncludesTax'],
  ) {
    form.setValue('priceIncludesTax', value, { shouldDirty: true });
  }
  const secondaryCurrency =
    useWatch({ control: form.control, name: 'secondaryCurrency' }) ?? 'none';
  function setSecondaryCurrency(
    value: PricingSettingsFormInput['secondaryCurrency'],
  ) {
    form.setValue('secondaryCurrency', value, { shouldDirty: true });
  }
  const secondaryRate =
    useWatch({ control: form.control, name: 'secondaryRate' }) ?? '';
  function setSecondaryRate(value: PricingSettingsFormInput['secondaryRate']) {
    form.setValue('secondaryRate', value, { shouldDirty: true });
  }
  const otherLevyLabel =
    useWatch({ control: form.control, name: 'otherLevyLabel' }) ?? '';
  function setOtherLevyLabel(
    value: PricingSettingsFormInput['otherLevyLabel'],
  ) {
    form.setValue('otherLevyLabel', value, { shouldDirty: true });
  }
  const otherLevyNaira =
    useWatch({ control: form.control, name: 'otherLevyNaira' }) ?? '';
  function setOtherLevyNaira(
    value: PricingSettingsFormInput['otherLevyNaira'],
  ) {
    form.setValue('otherLevyNaira', value, { shouldDirty: true });
  }

  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  async function submitSettings(values: PricingSettingsFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'pricing',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'Pricing & tax settings saved', type: 'success' });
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

  const proposedTaxBps = percentageToBps(Number(taxPercent));
  const proposedServiceBps = percentageToBps(Number(serviceChargePercent));
  const proposedLevyMinor = otherLevyNaira ? nairaToMinor(otherLevyNaira) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing & Tax Settings"
        description="Currency standards, VAT basis, service charges and worked stay simulations."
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
              Currency Configuration
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="baseCurrency" className="font-semibold">
                    Primary Currency
                  </Label>
                  <Lock
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                </div>
                <Input
                  id="baseCurrency"
                  value="NGN (Nigerian Naira - ₦)"
                  disabled
                  className="mt-1 min-h-11 bg-muted/30 font-mono text-muted-foreground"
                />
                <p className="mt-1 text-caption text-muted-foreground">
                  Read-only: Locked to NGN because active reservations and
                  financial ledgers exist.
                </p>
              </div>

              <div>
                <Label htmlFor="secondaryCurrency">
                  Secondary Display Currency
                </Label>
                <>
                  <Controller
                    control={form.control}
                    name="secondaryCurrency"
                    render={({ field }) => (
                      <Select
                        value={secondaryCurrency}
                        onValueChange={(val) => {
                          if (val) {
                            setSecondaryCurrency(val);
                          }
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="secondaryCurrency"
                          className="mt-1 min-h-11"
                        >
                          <SelectValue placeholder="Select display currency" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">
                            None (Naira only)
                          </SelectItem>
                          <SelectItem value="USD">
                            USD ($ - US Dollar)
                          </SelectItem>
                          <SelectItem value="GBP">
                            GBP (£ - British Pound)
                          </SelectItem>
                          <SelectItem value="EUR">EUR (€ - Euro)</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.getFieldState('secondaryCurrency', form.formState)
                    .error && (
                    <p
                      id="page-secondaryCurrency-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('secondaryCurrency', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  For guest display only. All transactions are charged in NGN.
                </p>
              </div>

              {secondaryCurrency !== 'none' && (
                <div>
                  <Label htmlFor="exchangeRate">
                    Exchange Rate (1 {secondaryCurrency} = NGN)
                  </Label>
                  <>
                    <Input
                      {...form.register('secondaryRate')}
                      aria-invalid={Boolean(
                        form.getFieldState('secondaryRate', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('secondaryRate', form.formState)
                          .error
                          ? 'exchangeRate-validation-error'
                          : undefined
                      }
                      id="exchangeRate"
                      type="number"
                      step="0.01"
                      value={secondaryRate}
                      onChange={(e) => {
                        setSecondaryRate(e.target.value);
                      }}
                      placeholder="e.g. 1650.00"
                      className="mt-1 min-h-11 font-mono"
                    />
                    {form.getFieldState('secondaryRate', form.formState)
                      .error && (
                      <p
                        id="exchangeRate-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('secondaryRate', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                </div>
              )}
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Taxes, VAT &amp; Service Charges
            </h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div>
                  <Label
                    htmlFor="taxIncludedSwitch"
                    className="text-small font-semibold"
                  >
                    Prices Displayed Include Tax
                  </Label>
                  <p className="text-caption text-muted-foreground">
                    When enabled, room nightly rates shown on website already
                    include VAT.
                  </p>
                </div>
                <>
                  <Controller
                    control={form.control}
                    name="priceIncludesTax"
                    render={({ field }) => (
                      <Switch
                        ref={field.ref}
                        onBlur={field.onBlur}
                        id="taxIncludedSwitch"
                        checked={priceIncludesTax}
                        onCheckedChange={(val) => {
                          setPriceIncludesTax(val);
                        }}
                      />
                    )}
                  />
                  {form.getFieldState('priceIncludesTax', form.formState)
                    .error && (
                    <p
                      id="taxIncludedSwitch-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('priceIncludesTax', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="taxPercent">VAT Rate (%)</Label>
                  <div className="relative mt-1">
                    <>
                      <Input
                        {...form.register('taxPercent')}
                        aria-invalid={Boolean(
                          form.getFieldState('taxPercent', form.formState)
                            .error,
                        )}
                        aria-describedby={
                          form.getFieldState('taxPercent', form.formState).error
                            ? 'taxPercent-validation-error'
                            : undefined
                        }
                        id="taxPercent"
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        value={taxPercent}
                        onChange={(e) => {
                          setTaxPercent(parseFloat(e.target.value) || 0);
                        }}
                        className="min-h-11 pr-8 font-mono"
                      />
                      {form.getFieldState('taxPercent', form.formState)
                        .error && (
                        <p
                          id="taxPercent-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState('taxPercent', form.formState)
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
                    Nigerian statutory standard VAT is 7.50% (stored as 750
                    basis points).
                  </p>
                </div>

                <div>
                  <Label htmlFor="servicePercent">Service Charge (%)</Label>
                  <div className="relative mt-1">
                    <>
                      <Input
                        {...form.register('serviceChargePercent')}
                        aria-invalid={Boolean(
                          form.getFieldState(
                            'serviceChargePercent',
                            form.formState,
                          ).error,
                        )}
                        aria-describedby={
                          form.getFieldState(
                            'serviceChargePercent',
                            form.formState,
                          ).error
                            ? 'servicePercent-validation-error'
                            : undefined
                        }
                        id="servicePercent"
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        value={serviceChargePercent}
                        onChange={(e) => {
                          setServiceChargePercent(
                            parseFloat(e.target.value) || 0,
                          );
                        }}
                        className="min-h-11 pr-8 font-mono"
                      />
                      {form.getFieldState(
                        'serviceChargePercent',
                        form.formState,
                      ).error && (
                        <p
                          id="servicePercent-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState(
                              'serviceChargePercent',
                              form.formState,
                            ).error?.message
                          }
                        </p>
                      )}
                    </>
                    <span className="pointer-events-none absolute top-3 right-3 text-small text-muted-foreground">
                      %
                    </span>
                  </div>
                  <p className="mt-1 text-caption text-muted-foreground">
                    Staff service surcharge applied to reservation subtotal.
                  </p>
                </div>

                <div>
                  <Label htmlFor="otherLevyLabel">
                    Optional Other Levy Label
                  </Label>
                  <>
                    <Input
                      {...form.register('otherLevyLabel')}
                      aria-invalid={Boolean(
                        form.getFieldState('otherLevyLabel', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('otherLevyLabel', form.formState)
                          .error
                          ? 'otherLevyLabel-validation-error'
                          : undefined
                      }
                      id="otherLevyLabel"
                      value={otherLevyLabel}
                      onChange={(e) => {
                        setOtherLevyLabel(e.target.value);
                      }}
                      placeholder="e.g. Lagos State Tourism Levy"
                      className="mt-1 min-h-11"
                    />
                    {form.getFieldState('otherLevyLabel', form.formState)
                      .error && (
                      <p
                        id="otherLevyLabel-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('otherLevyLabel', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div>
                  <Label htmlFor="otherLevyNaira">Levy Fixed Amount (₦)</Label>
                  <>
                    <Input
                      {...form.register('otherLevyNaira')}
                      aria-invalid={Boolean(
                        form.getFieldState('otherLevyNaira', form.formState)
                          .error,
                      )}
                      aria-describedby={
                        form.getFieldState('otherLevyNaira', form.formState)
                          .error
                          ? 'otherLevyNaira-validation-error'
                          : undefined
                      }
                      id="otherLevyNaira"
                      type="number"
                      step="0.01"
                      min={0}
                      value={otherLevyNaira}
                      onChange={(e) => {
                        setOtherLevyNaira(e.target.value);
                      }}
                      placeholder="1500.00"
                      className="mt-1 min-h-11 font-mono"
                    />
                    {form.getFieldState('otherLevyNaira', form.formState)
                      .error && (
                      <p
                        id="otherLevyNaira-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('otherLevyNaira', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                </div>
              </div>
            </div>
          </Card>

          <WorkedPricingExample
            currentTaxBps={settings.taxBps ?? 750}
            currentServiceChargeBps={settings.serviceChargeBps ?? 0}
            currentTaxIncluded={Boolean(settings.priceDisplayIncludesTax)}
            proposedTaxBps={proposedTaxBps}
            proposedServiceChargeBps={proposedServiceBps}
            proposedTaxIncluded={priceIncludesTax}
            proposedOtherLevy={
              otherLevyLabel && proposedLevyMinor > 0
                ? { label: otherLevyLabel, amountMinor: proposedLevyMinor }
                : null
            }
          />

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            scopeNote="Applies to new quotes. Existing bookings keep their agreed prices and tax rules."
          />
        </fieldset>
      </form>
    </div>
  );
}

export default function PricingSettingsPage() {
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
  return <PricingSettingsEditor initialSettings={settingsQuery.data.data} />;
}
