'use client';

import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Lock, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { BankAccountsManager } from '@/components/admin/settings/BankAccountsManager';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { useAdminAccount } from '@/hooks/services/admin/use-account';
import {
  useAdminSettings,
  useBankAccounts,
  useSaveAdminSettings,
  useTestPaymentConnection,
} from '@/hooks/services/admin/use-settings';
import { paymentsSettingsDefaults } from '@/lib/forms/settings-defaults';
import { paymentsSettingsFormSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  PaymentsSettingsFormInput,
  PaymentsSettingsFormOutput,
} from '@/types/settings-admin.types';

function PaymentsSettingsEditor({
  initialSettings,
  userRole,
}: {
  initialSettings: AdminSettingsData;
  userRole: 'owner' | 'manager';
}) {
  const banksQuery = useBankAccounts();
  const form = useForm<
    PaymentsSettingsFormInput,
    unknown,
    PaymentsSettingsFormOutput
  >({
    resolver: zodResolver(
      paymentsSettingsFormSchema(
        Boolean(banksQuery.data?.data.some((account) => account.isActive)),
      ),
    ),
    defaultValues: paymentsSettingsDefaults(initialSettings),
  });

  const testPaymentConnectionMutation = useTestPaymentConnection();
  const saveAdminSettingsMutation = useSaveAdminSettings();

  const router = useRouter();

  const bankAccounts = banksQuery.data?.data ?? [];
  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialSettings.settings.updatedAt,
  );

  const paymentMode =
    useWatch({ control: form.control, name: 'paymentMode' }) ?? 'full';
  function setPaymentMode(value: PaymentsSettingsFormInput['paymentMode']) {
    form.setValue('paymentMode', value, { shouldDirty: true });
  }
  const depositPercent =
    useWatch({ control: form.control, name: 'depositPercent' }) ?? 30;
  function setDepositPercent(
    value: PaymentsSettingsFormInput['depositPercent'],
  ) {
    form.setValue('depositPercent', value, { shouldDirty: true });
  }
  const allowCard =
    useWatch({ control: form.control, name: 'allowCard' }) ?? true;
  function setAllowCard(value: PaymentsSettingsFormInput['allowCard']) {
    form.setValue('allowCard', value, { shouldDirty: true });
  }
  const allowTransfer =
    useWatch({ control: form.control, name: 'allowTransfer' }) ?? true;
  function setAllowTransfer(value: PaymentsSettingsFormInput['allowTransfer']) {
    form.setValue('allowTransfer', value, { shouldDirty: true });
  }
  const allowPayAtHotel =
    useWatch({ control: form.control, name: 'allowPayAtHotel' }) ?? false;
  function setAllowPayAtHotel(
    value: PaymentsSettingsFormInput['allowPayAtHotel'],
  ) {
    form.setValue('allowPayAtHotel', value, { shouldDirty: true });
  }
  const onlineProvider =
    useWatch({ control: form.control, name: 'onlineProvider' }) ?? 'paystack';
  function setOnlineProvider(
    value: PaymentsSettingsFormInput['onlineProvider'],
  ) {
    form.setValue('onlineProvider', value, { shouldDirty: true });
  }
  const confirmationMode =
    useWatch({ control: form.control, name: 'confirmationMode' }) ?? 'instant';
  function setConfirmationMode(
    value: PaymentsSettingsFormInput['confirmationMode'],
  ) {
    form.setValue('confirmationMode', value, { shouldDirty: true });
  }
  const holdMinutes =
    useWatch({ control: form.control, name: 'holdMinutes' }) ?? 15;
  function setHoldMinutes(value: PaymentsSettingsFormInput['holdMinutes']) {
    form.setValue('holdMinutes', value, { shouldDirty: true });
  }

  const [testingProvider, setTestingProvider] = useState(false);
  const [providerStatusMessage, setProviderStatusMessage] = useState<
    string | null
  >(null);
  const [providerStatusType, setProviderStatusType] = useState<
    'success' | 'error' | null
  >(null);

  const { isDirty } = form.formState;
  const isSaving =
    form.formState.isSubmitting || saveAdminSettingsMutation.isPending;
  const [staleError, setStaleError] = useState<string | null>(null);

  async function refreshBanks() {
    await banksQuery.refetch();
  }

  async function handleTestConnection() {
    setTestingProvider(true);
    setProviderStatusMessage(null);
    setProviderStatusType(null);

    try {
      const res = await testPaymentConnectionMutation.mutateAsync([
        onlineProvider,
      ]);

      const data = res;

      setProviderStatusType('success');
      setProviderStatusMessage(
        data.data.message || 'Connection verified successfully.',
      );
      toast.add({ title: 'Connection verified', type: 'success' });
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409)
        setStaleError(error.message);
      setProviderStatusType('error');
      setProviderStatusMessage(
        ERROR_MESSAGES.NETWORK_ERROR_ATTEMPTING_CONNECTION_TEST,
      );
    } finally {
      setTestingProvider(false);
    }
  }

  async function submitSettings(values: PaymentsSettingsFormOutput) {
    if (saveAdminSettingsMutation.isPending || !initialVersion) return;
    setStaleError(null);
    try {
      const res = await saveAdminSettingsMutation.mutateAsync([
        'payments',
        values,
        initialVersion,
      ]);

      const data = res;

      toast.add({ title: 'Payment settings saved', type: 'success' });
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

  const isReadOnlyManager = userRole === 'manager';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Confirmation"
        description="Online payment providers, booking confirmation modes, checkout hold timer, and bank accounts."
      />

      <SettingsNav />
      <div role="alert">
        {Object.keys(form.formState.errors).length > 0 &&
          'Please check the highlighted fields below.'}
      </div>

      {isReadOnlyManager && (
        <div className="flex items-center gap-3 rounded-card border border-line bg-card p-4 text-muted-foreground shadow-xs">
          <Lock className="size-5 shrink-0" />
          <p className="text-small">
            <strong className="text-ink">Manager View-Only Access:</strong>{' '}
            Modifying payment policies, deposit rules, and receiving bank
            accounts requires Owner credentials.
          </p>
        </div>
      )}

      <form noValidate onSubmit={handleSave} className="space-y-6">
        <fieldset disabled={isSaving || isReadOnlyManager} className="contents">
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Payment Collection Mode
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="paymentModeSelect">Collection Mode *</Label>
                <>
                  <Controller
                    control={form.control}
                    name="paymentMode"
                    render={({ field }) => (
                      <Select
                        value={paymentMode}
                        disabled={isReadOnlyManager}
                        onValueChange={(val) => {
                          setPaymentMode(
                            val as 'full' | 'deposit' | 'pay_at_hotel',
                          );
                          if (val === 'pay_at_hotel') setAllowPayAtHotel(true);
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="paymentModeSelect"
                          className="mt-1 min-h-11"
                        >
                          <SelectValue placeholder="Select mode" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="full">
                            Full Online Payment (100% upfront)
                          </SelectItem>
                          <SelectItem value="deposit">
                            Deposit Online (Split payment)
                          </SelectItem>
                          <SelectItem value="pay_at_hotel">
                            Pay at Hotel Only (No online charge)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.getFieldState('paymentMode', form.formState).error && (
                    <p
                      id="page-paymentMode-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('paymentMode', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>

              {paymentMode === 'deposit' && (
                <div>
                  <Label htmlFor="depositPercent">
                    Required Deposit Percentage (%) *
                  </Label>
                  <div className="relative mt-1">
                    <>
                      <Input
                        {...form.register('depositPercent')}
                        aria-invalid={Boolean(
                          form.getFieldState('depositPercent', form.formState)
                            .error,
                        )}
                        aria-describedby={
                          form.getFieldState('depositPercent', form.formState)
                            .error
                            ? 'depositPercent-validation-error'
                            : undefined
                        }
                        id="depositPercent"
                        type="number"
                        min={1}
                        max={99}
                        disabled={isReadOnlyManager}
                        value={depositPercent}
                        onChange={(e) => {
                          setDepositPercent(Number(e.target.value));
                        }}
                        className="min-h-11 pr-8 font-mono"
                        required
                      />
                      {form.getFieldState('depositPercent', form.formState)
                        .error && (
                        <p
                          id="depositPercent-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState('depositPercent', form.formState)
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
                    Remaining balance is collected at the front desk upon
                    arrival.
                  </p>
                </div>
              )}

              <div>
                <Label htmlFor="holdMinutes">
                  Hold Duration (5 to 60 Minutes) *
                </Label>
                <>
                  <Input
                    {...form.register('holdMinutes')}
                    aria-invalid={Boolean(
                      form.getFieldState('holdMinutes', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('holdMinutes', form.formState).error
                        ? 'holdMinutes-validation-error'
                        : undefined
                    }
                    id="holdMinutes"
                    type="number"
                    min={5}
                    max={60}
                    disabled={isReadOnlyManager}
                    value={holdMinutes}
                    onChange={(e) => {
                      setHoldMinutes(Number(e.target.value));
                    }}
                    className="mt-1 min-h-11 font-mono"
                    required
                  />
                  {form.getFieldState('holdMinutes', form.formState).error && (
                    <p
                      id="holdMinutes-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('holdMinutes', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
                <p className="mt-1 text-caption text-muted-foreground">
                  Temporary inventory hold countdown during guest checkout.
                </p>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-4">
              <Label className="text-small font-semibold">
                Accepted Payment Methods
              </Label>

              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2">
                  <>
                    <Controller
                      control={form.control}
                      name="allowCard"
                      render={({ field }) => (
                        <Checkbox
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="chkCard"
                          checked={allowCard}
                          disabled={isReadOnlyManager}
                          onCheckedChange={(checked) => {
                            setAllowCard(Boolean(checked));
                          }}
                        />
                      )}
                    />
                    {form.getFieldState('allowCard', form.formState).error && (
                      <p
                        id="chkCard-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('allowCard', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
                  <Label
                    htmlFor="chkCard"
                    className="cursor-pointer text-small"
                  >
                    Online Card / Paystack
                  </Label>
                </div>

                <div className="flex items-center gap-2">
                  <>
                    <Controller
                      control={form.control}
                      name="allowTransfer"
                      render={({ field }) => (
                        <Checkbox
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="chkTransfer"
                          checked={allowTransfer}
                          disabled={isReadOnlyManager}
                          onCheckedChange={(checked) => {
                            setAllowTransfer(Boolean(checked));
                          }}
                        />
                      )}
                    />
                    {form.getFieldState('allowTransfer', form.formState)
                      .error && (
                      <p
                        id="chkTransfer-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('allowTransfer', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                  <Label
                    htmlFor="chkTransfer"
                    className="cursor-pointer text-small"
                  >
                    Bank Transfer &amp; Proof Upload
                  </Label>
                </div>

                <div className="flex items-center gap-2">
                  <>
                    <Controller
                      control={form.control}
                      name="allowPayAtHotel"
                      render={({ field }) => (
                        <Checkbox
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="chkPayHotel"
                          checked={allowPayAtHotel}
                          disabled={isReadOnlyManager}
                          onCheckedChange={(checked) => {
                            setAllowPayAtHotel(Boolean(checked));
                          }}
                        />
                      )}
                    />
                    {form.getFieldState('allowPayAtHotel', form.formState)
                      .error && (
                      <p
                        id="chkPayHotel-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('allowPayAtHotel', form.formState)
                            .error?.message
                        }
                      </p>
                    )}
                  </>
                  <Label
                    htmlFor="chkPayHotel"
                    className="cursor-pointer text-small"
                  >
                    Pay at Hotel on Arrival
                  </Label>
                </div>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Online Processor Connection
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="onlineProvider">Processor Provider</Label>
                <>
                  <Controller
                    control={form.control}
                    name="onlineProvider"
                    render={({ field }) => (
                      <Select
                        value={onlineProvider}
                        disabled
                        onValueChange={(val) => {
                          setOnlineProvider(
                            val as 'paystack' | 'flutterwave' | 'stripe',
                          );
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          onBlur={field.onBlur}
                          id="onlineProvider"
                          className="mt-1 min-h-11"
                        >
                          <SelectValue placeholder="Select processor" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="paystack">Paystack</SelectItem>
                          <SelectItem value="flutterwave">
                            Flutterwave
                          </SelectItem>
                          <SelectItem value="stripe">Stripe</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.getFieldState('onlineProvider', form.formState)
                    .error && (
                    <p
                      id="page-onlineProvider-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('onlineProvider', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="flex items-end">
                <Button
                  type="button"
                  variant="secondary"
                  loading={testingProvider}
                  onClick={handleTestConnection}
                  className="min-h-11 w-full"
                >
                  <RefreshCw className="mr-2 size-4" /> Test Connection
                </Button>
              </div>
            </div>

            {providerStatusMessage && (
              <Alert variant="destructive" size="sm">
                {providerStatusType === 'success' ? (
                  <CheckCircle2 className="size-4 shrink-0" />
                ) : (
                  <AlertCircle className="size-4 shrink-0" />
                )}
                <span>{providerStatusMessage}</span>
              </Alert>
            )}

            <p className="text-caption text-muted-foreground">
              Api keys are managed through secure server environment variables
              (PAYMENT_PAYSTACK_SECRET_KEY) and are never exposed to browser
              clients.
            </p>
          </Card>

          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-body font-semibold">
              Booking Confirmation Workflow
            </h2>

            <div className="max-w-md">
              <Label htmlFor="confirmationMode">Confirmation Mode *</Label>
              <>
                <Controller
                  control={form.control}
                  name="confirmationMode"
                  render={({ field }) => (
                    <Select
                      value={confirmationMode}
                      disabled={isReadOnlyManager}
                      onValueChange={(val) => {
                        setConfirmationMode(
                          val as 'instant' | 'manual_approval',
                        );
                      }}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        onBlur={field.onBlur}
                        id="confirmationMode"
                        className="mt-1 min-h-11"
                      >
                        <SelectValue placeholder="Select confirmation mode" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="instant">
                          Instant Confirmation (Automatic)
                        </SelectItem>
                        <SelectItem value="manual_approval">
                          Manual Staff Approval Required
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.getFieldState('confirmationMode', form.formState)
                  .error && (
                  <p
                    id="page-confirmationMode-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('confirmationMode', form.formState)
                        .error?.message
                    }
                  </p>
                )}
              </>
              <p className="mt-1 text-caption text-muted-foreground">
                Manual approval holds rooms as pending until front desk staff
                accept or decline the reservation.
              </p>
            </div>
          </Card>

          <Card className="rounded-card border-line bg-card p-5 shadow-xs">
            <BankAccountsManager
              accounts={bankAccounts}
              readOnly={isReadOnlyManager}
              onRefresh={refreshBanks}
            />
          </Card>

          <SaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            staleError={staleError}
            onSave={handleSave}
            onReviewStale={() => window.location.reload()}
            readOnly={isReadOnlyManager}
            readOnlyMessage="Only owners have permissions to modify payment and bank settings."
            scopeNote="Applies to new bookings. Existing bookings keep the rules they were made under."
          />
        </fieldset>
      </form>
    </div>
  );
}

export default function PaymentsSettingsPage() {
  const settingsQuery = useAdminSettings();
  const accountQuery = useAdminAccount();
  if (settingsQuery.isPending || accountQuery.isPending)
    return (
      <div className="p-8 text-center text-muted-foreground">
        Loading settings...
      </div>
    );
  if (settingsQuery.isError || accountQuery.isError)
    return (
      <div role="alert">
        Could not load settings.{' '}
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => {
            void settingsQuery.refetch();
            void accountQuery.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  return (
    <PaymentsSettingsEditor
      initialSettings={settingsQuery.data.data}
      userRole={accountQuery.data.role === 'owner' ? 'owner' : 'manager'}
    />
  );
}
