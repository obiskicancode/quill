'use client';

import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { BankAccountsManager } from '@/components/admin/settings/BankAccountsManager';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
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
import type { BankAccount } from '@/db/types';
import { bpsToPercentage, percentageToBps } from '@/lib/rate-resolution';
import { objectSettings } from '@/lib/settings/update-fields';

export default function PaymentsSettingsPage() {
  const router = useRouter();

  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [initialVersion, setInitialVersion] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<'owner' | 'manager'>('owner');

  // Form states
  const [paymentMode, setPaymentMode] = useState<
    'full' | 'deposit' | 'pay_at_hotel'
  >('full');
  const [depositPercent, setDepositPercent] = useState<number>(30);
  const [allowCard, setAllowCard] = useState(true);
  const [allowTransfer, setAllowTransfer] = useState(true);
  const [allowPayAtHotel, setAllowPayAtHotel] = useState(false);
  const [onlineProvider, setOnlineProvider] = useState<
    'paystack' | 'flutterwave' | 'stripe'
  >('paystack');
  const [confirmationMode, setConfirmationMode] = useState<
    'instant' | 'manual_approval'
  >('instant');
  const [holdMinutes, setHoldMinutes] = useState<number>(15);

  // Provider test state
  const [testingProvider, setTestingProvider] = useState(false);
  const [providerStatusMessage, setProviderStatusMessage] = useState<
    string | null
  >(null);
  const [providerStatusType, setProviderStatusType] = useState<
    'success' | 'error' | null
  >(null);

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [settingsRes, banksRes, authRes] = await Promise.all([
          adminService.getAdminSettings(),
          adminService.listBankAccounts(),
          adminService.getAccount(),
        ]);

        const settingsData = settingsRes;
        const banksData = banksRes;
        const authData = authRes;

        if (cancelled) return;

        if (
          authData.data.role === 'owner' ||
          authData.data.role === 'manager'
        ) {
          setUserRole(authData.data.role);
        }

        if (settingsData.data?.settings) {
          const s = settingsData.data.settings;
          setInitialVersion(s.updatedAt);

          // Derive payment mode
          if (objectSettings(s.manageSettings).paymentMode === 'pay_at_hotel') {
            setPaymentMode('pay_at_hotel');
          } else if (
            objectSettings(s.manageSettings).paymentMode === 'deposit'
          ) {
            setPaymentMode('deposit');
            setDepositPercent(bpsToPercentage(s.depositBps));
          } else {
            setPaymentMode('full');
          }

          setOnlineProvider(settingsData.data.paymentProvider);
          setAllowCard(Boolean(s.allowOnlinePayment));
          setAllowTransfer(Boolean(s.allowBankTransfer));
          setAllowPayAtHotel(Boolean(s.allowPayAtHotel));
          setConfirmationMode(
            (s.confirmationModeDefault as 'instant' | 'manual_approval') ||
              'instant',
          );
          setHoldMinutes(s.holdMinutes ?? 15);
        }

        if (banksData.data) {
          setBankAccounts(banksData.data);
        }
      } catch (error) {
        if (error instanceof ServiceError && error.status === 409)
          setStaleError(error.message);
        if (!cancelled) {
          toast.add({
            title: 'Error',
            description:
              error instanceof Error
                ? error.message
                : 'Failed to load payments settings.',
            type: 'error',
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshBanks() {
    try {
      const res = await adminService.listBankAccounts();
      const data = res;
      if (data.data) {
        setBankAccounts(data.data);
      }
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409)
        setStaleError(error.message);
      // silently ignore refresh errors
    }
  }

  async function handleTestConnection() {
    setTestingProvider(true);
    setProviderStatusMessage(null);
    setProviderStatusType(null);

    try {
      const res = await adminService.testPaymentConnection(onlineProvider);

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
      setProviderStatusMessage('Network error attempting connection test.');
    } finally {
      setTestingProvider(false);
    }
  }

  async function handleSave() {
    const acceptedMethods: ('card' | 'bank_transfer' | 'pay_at_hotel')[] = [];
    if (allowCard) acceptedMethods.push('card');
    if (allowTransfer) acceptedMethods.push('bank_transfer');
    if (allowPayAtHotel) acceptedMethods.push('pay_at_hotel');

    if (acceptedMethods.length === 0) {
      toast.add({
        title: 'Validation error',
        description: 'At least one payment method must be accepted.',
        type: 'error',
      });
      return;
    }

    if (paymentMode === 'pay_at_hotel' && !allowPayAtHotel) {
      toast.add({
        title: 'Contradiction',
        description:
          '"Pay at hotel" payment mode requires "Pay at hotel" to be an accepted method.',
        type: 'error',
      });
      return;
    }

    // Require active bank account if bank transfer accepted
    if (allowTransfer && !bankAccounts.some((b) => b.isActive)) {
      toast.add({
        title: 'Bank account required',
        description:
          'You must have at least one active bank account while bank transfer is an accepted method.',
        type: 'error',
      });
      return;
    }

    setIsSaving(true);
    setStaleError(null);

    const depositBps =
      paymentMode === 'deposit' ? percentageToBps(depositPercent) : 0;

    try {
      const res = await adminService.saveAdminSettings(
        'payments',
        {
          version: initialVersion,
          paymentMode,
          depositBps,
          acceptedMethods,
          onlineProvider,
          confirmationModeDefault: confirmationMode,
          holdMinutes: Number(holdMinutes),
        },
        initialVersion,
      );

      const data = res;

      toast.add({ title: 'Payment settings saved', type: 'success' });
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
        Loading payment settings...
      </div>
    );
  }

  const isReadOnlyManager = userRole === 'manager';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Confirmation"
        description="Online payment providers, booking confirmation modes, checkout hold timer, and bank accounts."
      />

      <SettingsNav />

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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-6"
      >
        {/* Payment Modes */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Payment Collection Mode
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="paymentModeSelect">Collection Mode *</Label>
              <Select
                value={paymentMode}
                disabled={isReadOnlyManager}
                onValueChange={(val) => {
                  setPaymentMode(val as 'full' | 'deposit' | 'pay_at_hotel');
                  if (val === 'pay_at_hotel') setAllowPayAtHotel(true);
                  setIsDirty(true);
                }}
              >
                <SelectTrigger id="paymentModeSelect" className="mt-1 min-h-11">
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
            </div>

            {paymentMode === 'deposit' && (
              <div>
                <Label htmlFor="depositPercent">
                  Required Deposit Percentage (%) *
                </Label>
                <div className="relative mt-1">
                  <Input
                    id="depositPercent"
                    type="number"
                    min={1}
                    max={99}
                    disabled={isReadOnlyManager}
                    value={depositPercent}
                    onChange={(e) => {
                      setDepositPercent(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="min-h-11 pr-8 font-mono"
                    required
                  />
                  <span className="pointer-events-none absolute top-3 right-3 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Remaining balance is collected at the front desk upon arrival.
                </p>
              </div>
            )}

            <div>
              <Label htmlFor="holdMinutes">
                Hold Duration (5 to 60 Minutes) *
              </Label>
              <Input
                id="holdMinutes"
                type="number"
                min={5}
                max={60}
                disabled={isReadOnlyManager}
                value={holdMinutes}
                onChange={(e) => {
                  setHoldMinutes(Number(e.target.value));
                  setIsDirty(true);
                }}
                className="mt-1 min-h-11 font-mono"
                required
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Temporary inventory hold countdown during guest checkout.
              </p>
            </div>
          </div>

          {/* Accepted Methods Checkboxes */}
          <div className="space-y-3 border-t border-line pt-4">
            <Label className="text-small font-semibold">
              Accepted Payment Methods
            </Label>

            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="chkCard"
                  checked={allowCard}
                  disabled={isReadOnlyManager}
                  onCheckedChange={(checked) => {
                    setAllowCard(Boolean(checked));
                    setIsDirty(true);
                  }}
                />
                <Label htmlFor="chkCard" className="cursor-pointer text-small">
                  Online Card / Paystack
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="chkTransfer"
                  checked={allowTransfer}
                  disabled={isReadOnlyManager}
                  onCheckedChange={(checked) => {
                    setAllowTransfer(Boolean(checked));
                    setIsDirty(true);
                  }}
                />
                <Label
                  htmlFor="chkTransfer"
                  className="cursor-pointer text-small"
                >
                  Bank Transfer &amp; Proof Upload
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="chkPayHotel"
                  checked={allowPayAtHotel}
                  disabled={isReadOnlyManager}
                  onCheckedChange={(checked) => {
                    setAllowPayAtHotel(Boolean(checked));
                    setIsDirty(true);
                  }}
                />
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

        {/* Online Provider Status */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Online Processor Connection
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="onlineProvider">Processor Provider</Label>
              <Select
                value={onlineProvider}
                disabled
                onValueChange={(val) => {
                  setOnlineProvider(
                    val as 'paystack' | 'flutterwave' | 'stripe',
                  );
                  setIsDirty(true);
                }}
              >
                <SelectTrigger id="onlineProvider" className="mt-1 min-h-11">
                  <SelectValue placeholder="Select processor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="paystack">Paystack</SelectItem>
                  <SelectItem value="flutterwave">Flutterwave</SelectItem>
                  <SelectItem value="stripe">Stripe</SelectItem>
                </SelectContent>
              </Select>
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
            <div
              className={`flex items-center gap-2 rounded-control border p-3 text-small ${
                providerStatusType === 'success'
                  ? 'border-primary/20 bg-primary/10 text-primary'
                  : 'border-destructive/20 bg-destructive/10 text-destructive'
              }`}
            >
              {providerStatusType === 'success' ? (
                <CheckCircle2 className="size-4 shrink-0" />
              ) : (
                <AlertCircle className="size-4 shrink-0" />
              )}
              <span>{providerStatusMessage}</span>
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Api keys are managed through secure server environment variables
            (PAYSTACK_SECRET_KEY, FLUTTERWAVE_SECRET_KEY, STRIPE_SECRET_KEY) and
            are never exposed to browser clients.
          </p>
        </Card>

        {/* Confirmation Mode */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Booking Confirmation Workflow
          </h2>

          <div className="max-w-md">
            <Label htmlFor="confirmationMode">Confirmation Mode *</Label>
            <Select
              value={confirmationMode}
              disabled={isReadOnlyManager}
              onValueChange={(val) => {
                setConfirmationMode(val as 'instant' | 'manual_approval');
                setIsDirty(true);
              }}
            >
              <SelectTrigger id="confirmationMode" className="mt-1 min-h-11">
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
            <p className="mt-1 text-xs text-muted-foreground">
              Manual approval holds rooms as pending until front desk staff
              accept or decline the reservation.
            </p>
          </div>
        </Card>

        {/* Bank Accounts Manager Component */}
        <Card className="rounded-card border-line bg-card p-5 shadow-xs">
          <BankAccountsManager
            accounts={bankAccounts}
            readOnly={isReadOnlyManager}
            onRefresh={refreshBanks}
          />
        </Card>

        {/* Save Bar */}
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
      </form>
    </div>
  );
}
