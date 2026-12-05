'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { PageHeader } from '@/components/admin/PageHeader';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { WorkedCancellationExample } from '@/components/admin/settings/WorkedCancellationExample';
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
import { bpsToPercentage, percentageToBps } from '@/lib/rate-resolution';
import { objectSettings } from '@/lib/settings/update-fields';
import { CANCELLATION_PRESETS } from '@/lib/settings/worked-examples';

export default function CancellationSettingsPage() {
  const router = useRouter();

  const [initialVersion, setInitialVersion] = useState<string | null>(null);

  // Form states
  const [policyType, setPolicyType] = useState<
    'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom'
  >('moderate');
  const [freeHours, setFreeHours] = useState<number>(48);
  const [refundPercent, setRefundPercent] = useState<number>(0);
  const [refundTimeline, setRefundTimeline] = useState(
    'Refunds are processed within 5-10 business days.',
  );
  const [refundPolicyText, setRefundPolicyText] = useState('');
  const [noShowPolicy, setNoShowPolicy] = useState(
    'No-shows are charged 100% of the total reservation cost.',
  );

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
          setPolicyType(
            (s.cancellationPolicyType as
              | 'flexible'
              | 'moderate'
              | 'strict'
              | 'non_refundable'
              | 'custom') || 'moderate',
          );
          setFreeHours(s.freeCancellationHours ?? 48);
          setRefundPercent(bpsToPercentage(s.refundBpsAfterWindow ?? 0));
          const cancellation = objectSettings(
            objectSettings(s.policySettings).cancellation,
          );
          setRefundTimeline(
            typeof cancellation.refundTimelineText === 'string'
              ? cancellation.refundTimelineText
              : 'Refunds are processed within 5-10 business days.',
          );
          setRefundPolicyText(
            typeof cancellation.refundPolicyText === 'string'
              ? cancellation.refundPolicyText
              : '',
          );
          setNoShowPolicy(
            typeof cancellation.noShowPolicy === 'string'
              ? cancellation.noShowPolicy
              : 'No-shows are charged 100% of the total reservation cost.',
          );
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
              : 'Failed to load cancellation settings.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  function handleSelectPreset(
    preset: 'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom',
  ) {
    setPolicyType(preset);
    setIsDirty(true);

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
    setIsDirty(true);
  }

  async function handleSave() {
    setIsSaving(true);
    setStaleError(null);

    const refundBps = percentageToBps(Number(refundPercent));

    try {
      const res = await adminService.saveAdminSettings(
        'cancellation',
        {
          version: initialVersion,
          cancellationPolicyType: policyType,
          freeCancellationHours: Number(freeHours),
          refundBpsAfterWindow: refundBps,
          refundTimelineText: refundTimeline,
          refundPolicyText: refundPolicyText || null,
          noShowPolicyText: noShowPolicy,
        },
        initialVersion,
      );

      const data = res;

      toast.add({ title: 'Cancellation policy saved', type: 'success' });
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
        Loading cancellation settings...
      </div>
    );
  }

  const refundBpsAfterWindow = percentageToBps(Number(refundPercent));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cancellation Policy Settings"
        description="Cancellation presets, refund windows, no-show rules and live simulation."
      />

      <SettingsNav />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-6"
      >
        {/* Presets and Hours */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Policy Structure &amp; Windows
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="policyPresetSelect">
                Cancellation Policy Type
              </Label>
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
            </div>

            <div>
              <Label htmlFor="freeHoursInput">
                Free Cancellation Window (Hours)
              </Label>
              <Input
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
              <p className="mt-1 text-xs text-muted-foreground">
                Hours before 14:00 check-in. Example: 48h = 2 days before
                arrival.
              </p>
            </div>

            <div>
              <Label htmlFor="refundPercentInput">
                Refund After Window Closes (%)
              </Label>
              <div className="relative mt-1">
                <Input
                  id="refundPercentInput"
                  type="number"
                  min={0}
                  max={100}
                  value={refundPercent}
                  onChange={(e) =>
                    handleValueChange('refundPercent', Number(e.target.value))
                  }
                  className="min-h-11 pr-8 font-mono"
                  disabled={policyType === 'non_refundable'}
                />
                <span className="pointer-events-none absolute top-3 right-3 text-sm text-muted-foreground">
                  %
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Percentage of total stay refunded if cancelled after deadline.
              </p>
            </div>

            <div className="grid gap-4 pt-2 sm:col-span-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="refundTimeline">
                  Refund Processing Timeline
                </Label>
                <Input
                  id="refundTimeline"
                  value={refundTimeline}
                  onChange={(e) => {
                    setRefundTimeline(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Refunds are processed within 5-10 business days."
                  className="mt-1 min-h-11"
                />
              </div>

              <div>
                <Label htmlFor="noShowPolicy">No-Show Policy Text</Label>
                <Input
                  id="noShowPolicy"
                  value={noShowPolicy}
                  onChange={(e) => {
                    setNoShowPolicy(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="No-shows are charged 100% of the total booking cost."
                  className="mt-1 min-h-11"
                />
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="refundPolicyText">
                  Custom Guest Policy Disclosure Text (Optional)
                </Label>
                <Textarea
                  id="refundPolicyText"
                  rows={3}
                  value={refundPolicyText}
                  onChange={(e) => {
                    setRefundPolicyText(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Additional written policy terms shown on checkout and booking vouchers."
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  The system will warn you if this text contradicts the
                  structured numbers above.
                </p>
              </div>
            </div>
          </div>
        </Card>

        {/* Live Simulation & Contradiction Check */}
        <WorkedCancellationExample
          policyType={policyType}
          freeCancellationHours={freeHours}
          refundBpsAfterWindow={refundBpsAfterWindow}
          policyText={refundPolicyText}
        />

        {/* Save Bar */}
        <SaveBar
          isDirty={isDirty}
          isSaving={isSaving}
          staleError={staleError}
          onSave={handleSave}
          onReviewStale={() => window.location.reload()}
          scopeNote="Applies to new bookings only. Each booking keeps a permanent snapshot of the policy it was made under."
        />
      </form>
    </div>
  );
}
