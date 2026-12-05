'use client';

import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { WorkedPricingExample } from '@/components/admin/settings/WorkedPricingExample';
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
import {
  bpsToPercentage,
  nairaToMinor,
  percentageToBps,
} from '@/lib/rate-resolution';
import { objectSettings } from '@/lib/settings/update-fields';
import type { AdminHotelSettings as HotelSettings } from '@/types/settings-admin.types';

export default function PricingSettingsPage() {
  const router = useRouter();

  const [settings, setSettings] = useState<Partial<HotelSettings>>({});
  const [initialVersion, setInitialVersion] = useState<string | null>(null);

  // Form states in user-friendly units
  const [taxPercent, setTaxPercent] = useState<number>(7.5);
  const [serviceChargePercent, setServiceChargePercent] = useState<number>(0);
  const [priceIncludesTax, setPriceIncludesTax] = useState(false);
  const [secondaryCurrency, setSecondaryCurrency] = useState<string>('none');
  const [secondaryRate, setSecondaryRate] = useState<string>('');
  const [otherLevyLabel, setOtherLevyLabel] = useState<string>('');
  const [otherLevyNaira, setOtherLevyNaira] = useState<string>('');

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
          setSettings(s);
          const siteConfig = objectSettings(s.siteConfig);
          const checkout = objectSettings(s.manageSettings);
          setSecondaryCurrency(
            typeof siteConfig.secondaryCurrency === 'string'
              ? siteConfig.secondaryCurrency
              : 'none',
          );
          setSecondaryRate(
            typeof siteConfig.secondaryExchangeRate === 'number'
              ? siteConfig.secondaryExchangeRate.toString()
              : '',
          );
          setOtherLevyLabel(
            typeof checkout.levyLabel === 'string' ? checkout.levyLabel : '',
          );
          setOtherLevyNaira(
            typeof checkout.levyMinor === 'number' && checkout.levyMinor > 0
              ? (checkout.levyMinor / 100).toString()
              : '',
          );
          setTaxPercent(bpsToPercentage(s.taxBps ?? 750));
          setServiceChargePercent(bpsToPercentage(s.serviceChargeBps ?? 0));
          setPriceIncludesTax(Boolean(s.priceDisplayIncludesTax));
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
              : 'Failed to load pricing settings.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  async function handleSave() {
    setIsSaving(true);
    setStaleError(null);

    const taxBps = percentageToBps(Number(taxPercent));
    const serviceChargeBps = percentageToBps(Number(serviceChargePercent));
    const levyMinor = otherLevyNaira ? nairaToMinor(otherLevyNaira) : null;

    try {
      const res = await adminService.saveAdminSettings(
        'pricing',
        {
          version: initialVersion,
          currency: 'NGN',
          secondaryCurrency:
            secondaryCurrency !== 'none' ? secondaryCurrency : null,
          secondaryExchangeRate: secondaryRate
            ? parseFloat(secondaryRate)
            : null,
          priceDisplayIncludesTax: priceIncludesTax,
          taxBps,
          serviceChargeBps,
          otherLevyLabel: otherLevyLabel || null,
          otherLevyMinor: levyMinor,
        },
        initialVersion,
      );

      const data = res;

      toast.add({ title: 'Pricing & tax settings saved', type: 'success' });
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
        Loading pricing settings...
      </div>
    );
  }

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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-6"
      >
        {/* Currency Standards */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Currency Configuration
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Label htmlFor="baseCurrency" className="font-semibold">
                  Primary Currency
                </Label>
                <Lock className="size-3.5 text-muted-foreground" aria-hidden />
              </div>
              <Input
                id="baseCurrency"
                value="NGN (Nigerian Naira - ₦)"
                disabled
                className="mt-1 min-h-11 bg-muted/30 font-mono text-muted-foreground"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Read-only: Locked to NGN because active reservations and
                financial ledgers exist.
              </p>
            </div>

            <div>
              <Label htmlFor="secondaryCurrency">
                Secondary Display Currency
              </Label>
              <Select
                value={secondaryCurrency}
                onValueChange={(val) => {
                  if (val) {
                    setSecondaryCurrency(val);
                    setIsDirty(true);
                  }
                }}
              >
                <SelectTrigger id="secondaryCurrency" className="mt-1 min-h-11">
                  <SelectValue placeholder="Select display currency" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Naira only)</SelectItem>
                  <SelectItem value="USD">USD ($ - US Dollar)</SelectItem>
                  <SelectItem value="GBP">GBP (£ - British Pound)</SelectItem>
                  <SelectItem value="EUR">EUR (€ - Euro)</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                For guest display only. All transactions are charged in NGN.
              </p>
            </div>

            {secondaryCurrency !== 'none' && (
              <div>
                <Label htmlFor="exchangeRate">
                  Exchange Rate (1 {secondaryCurrency} = NGN)
                </Label>
                <Input
                  id="exchangeRate"
                  type="number"
                  step="0.01"
                  value={secondaryRate}
                  onChange={(e) => {
                    setSecondaryRate(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. 1650.00"
                  className="mt-1 min-h-11 font-mono"
                />
              </div>
            )}
          </div>
        </Card>

        {/* Taxes & Charges */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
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
                <p className="text-xs text-muted-foreground">
                  When enabled, room nightly rates shown on website already
                  include VAT.
                </p>
              </div>
              <Switch
                id="taxIncludedSwitch"
                checked={priceIncludesTax}
                onCheckedChange={(val) => {
                  setPriceIncludesTax(val);
                  setIsDirty(true);
                }}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="taxPercent">VAT Rate (%)</Label>
                <div className="relative mt-1">
                  <Input
                    id="taxPercent"
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={taxPercent}
                    onChange={(e) => {
                      setTaxPercent(parseFloat(e.target.value) || 0);
                      setIsDirty(true);
                    }}
                    className="min-h-11 pr-8 font-mono"
                  />
                  <span className="pointer-events-none absolute top-3 right-3 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nigerian statutory standard VAT is 7.50% (stored as 750 basis
                  points).
                </p>
              </div>

              <div>
                <Label htmlFor="servicePercent">Service Charge (%)</Label>
                <div className="relative mt-1">
                  <Input
                    id="servicePercent"
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={serviceChargePercent}
                    onChange={(e) => {
                      setServiceChargePercent(parseFloat(e.target.value) || 0);
                      setIsDirty(true);
                    }}
                    className="min-h-11 pr-8 font-mono"
                  />
                  <span className="pointer-events-none absolute top-3 right-3 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Staff service surcharge applied to reservation subtotal.
                </p>
              </div>

              <div>
                <Label htmlFor="otherLevyLabel">
                  Optional Other Levy Label
                </Label>
                <Input
                  id="otherLevyLabel"
                  value={otherLevyLabel}
                  onChange={(e) => {
                    setOtherLevyLabel(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Lagos State Tourism Levy"
                  className="mt-1 min-h-11"
                />
              </div>

              <div>
                <Label htmlFor="otherLevyNaira">Levy Fixed Amount (₦)</Label>
                <Input
                  id="otherLevyNaira"
                  type="number"
                  step="0.01"
                  min={0}
                  value={otherLevyNaira}
                  onChange={(e) => {
                    setOtherLevyNaira(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="1500.00"
                  className="mt-1 min-h-11 font-mono"
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Real-Time Worked Example */}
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

        {/* Save Bar */}
        <SaveBar
          isDirty={isDirty}
          isSaving={isSaving}
          staleError={staleError}
          onSave={handleSave}
          onReviewStale={() => window.location.reload()}
          scopeNote="Applies to new quotes. Existing bookings keep their agreed prices and tax rules."
        />
      </form>
    </div>
  );
}
