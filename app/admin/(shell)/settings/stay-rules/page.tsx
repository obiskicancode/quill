'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, Info, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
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
import type { AdminHotelSettings as HotelSettings } from '@/types/settings-admin.types';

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

export default function StayRulesPage() {
  const router = useRouter();

  const [settings, setSettings] = useState<Partial<HotelSettings>>({});
  const [initialVersion, setInitialVersion] = useState<string | null>(null);
  const [originalTimezone, setOriginalTimezone] = useState('Africa/Lagos');
  const [houseRules, setHouseRules] = useState<string[]>([]);
  const [newRule, setNewRule] = useState('');

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Timezone change confirm dialog
  const [tzModalOpen, setTzModalOpen] = useState(false);
  const [pendingTz, setPendingTz] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await adminService.getAdminSettings();
        const data = res;
        if (data.data?.settings) {
          setSettings({
            ...data.data.settings,
            checkInTime: data.data.settings.checkInTime.slice(0, 5),
            checkOutTime: data.data.settings.checkOutTime.slice(0, 5),
          });
          setOriginalTimezone(data.data.settings.timezone || 'Africa/Lagos');
          setHouseRules(data.data.settings.houseRules || []);
          setInitialVersion(data.data.settings.updatedAt);
        }
      } catch (error) {
        if (error instanceof ServiceError && error.status === 409)
          setStaleError(error.message);
        toast.add({
          title: 'Error',
          description:
            error instanceof Error
              ? error.message
              : 'Failed to load stay rules.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  function updateField<K extends keyof HotelSettings>(
    key: K,
    value: HotelSettings[K],
  ) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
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
    setIsDirty(true);
  }

  function removeHouseRule(index: number) {
    setHouseRules((prev) => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  }

  async function handleSave() {
    const minNights = Number(settings.minNights ?? 1);
    const maxNights = Number(settings.maxNights ?? 30);

    if (minNights > maxNights) {
      toast.add({
        title: 'Rule contradiction',
        description: 'Minimum nights cannot be greater than maximum nights.',
        type: 'error',
      });
      return;
    }

    setIsSaving(true);
    setStaleError(null);

    try {
      const res = await adminService.saveAdminSettings(
        'stay-rules',
        {
          version: initialVersion,
          timezone: settings.timezone,
          checkInTime: settings.checkInTime,
          checkOutTime: settings.checkOutTime,
          earlyCheckinPolicy: settings.earlyCheckinPolicy,
          lateCheckoutPolicy: settings.lateCheckoutPolicy,
          minNights,
          maxNights,
          maxAdvanceBookingDays: Number(settings.maxAdvanceBookingDays ?? 365),
          sameDayCutoff: settings.sameDayCutoff,
          childrenAllowed: settings.childrenAllowed,
          petsAllowed: settings.petsAllowed,
          petsPolicyText: settings.petsPolicyText,
          smokingPolicy: settings.smokingPolicy,
          idRequiredAtCheckIn: settings.idRequiredAtCheckIn,
          houseRules,
        },
        initialVersion,
      );

      const data = res;

      toast.add({ title: 'Stay rules saved', type: 'success' });
      setIsDirty(false);
      setOriginalTimezone(settings.timezone || 'Africa/Lagos');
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
        Loading stay rules...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stay Rules & Policies"
        description="Check-in/out windows, booking limits, property timezone and guest house rules."
      />

      <SettingsNav />

      {/* Staff Override Notice */}
      <div className="flex items-start gap-3 rounded-card border border-line bg-card p-4 shadow-xs">
        <Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <p className="text-small text-muted-foreground">
          <strong className="text-ink">Staff Override Policy:</strong> Booking
          window limits, minimum/maximum nights, and same-day cut-off times
          apply strictly to online guest bookings. Authorized staff members can
          override these limits on the front desk when creating manual
          reservations.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-6"
      >
        {/* Timezone & Clock Times */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Timezone &amp; Operational Hours
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="timezoneSelect">Property Timezone *</Label>
              <Select
                value={settings.timezone || 'Africa/Lagos'}
                onValueChange={(val) => val && handleTimezoneChange(val)}
              >
                <SelectTrigger id="timezoneSelect" className="mt-1 min-h-11">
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
            </div>

            <div>
              <Label htmlFor="checkInTime">Check-In Time (HH:MM) *</Label>
              <Input
                id="checkInTime"
                type="time"
                value={settings.checkInTime || '14:00'}
                onChange={(e) => updateField('checkInTime', e.target.value)}
                className="mt-1 min-h-11"
                required
              />
            </div>

            <div>
              <Label htmlFor="checkOutTime">Check-Out Time (HH:MM) *</Label>
              <Input
                id="checkOutTime"
                type="time"
                value={settings.checkOutTime || '12:00'}
                onChange={(e) => updateField('checkOutTime', e.target.value)}
                className="mt-1 min-h-11"
                required
              />
            </div>

            <div className="grid gap-4 pt-2 sm:col-span-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="earlyCheckinPolicy">
                  Early Check-In Policy
                </Label>
                <Input
                  id="earlyCheckinPolicy"
                  value={settings.earlyCheckinPolicy || ''}
                  onChange={(e) =>
                    updateField('earlyCheckinPolicy', e.target.value)
                  }
                  placeholder="Subject to availability. Early check-in before 10:00 carries a 50% night charge."
                  className="mt-1 min-h-11"
                />
              </div>

              <div>
                <Label htmlFor="lateCheckoutPolicy">
                  Late Check-Out Policy
                </Label>
                <Input
                  id="lateCheckoutPolicy"
                  value={settings.lateCheckoutPolicy || ''}
                  onChange={(e) =>
                    updateField('lateCheckoutPolicy', e.target.value)
                  }
                  placeholder="Complimentary up to 13:00 upon request. Late check-out after 14:00 is charged."
                  className="mt-1 min-h-11"
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Booking Limits */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
            Guest Booking Limits
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="minNights">Minimum Nights *</Label>
              <Input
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
            </div>

            <div>
              <Label htmlFor="maxNights">Maximum Nights *</Label>
              <Input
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
            </div>

            <div>
              <Label htmlFor="advanceDays">Max Advance Booking (Days)</Label>
              <Input
                id="advanceDays"
                type="number"
                min={1}
                max={730}
                value={settings.maxAdvanceBookingDays ?? 365}
                onChange={(e) =>
                  updateField('maxAdvanceBookingDays', Number(e.target.value))
                }
                className="mt-1 min-h-11"
                required
              />
            </div>

            <div>
              <Label htmlFor="sameDayCutoff">Same-Day Cut-off Time</Label>
              <Input
                id="sameDayCutoff"
                type="time"
                value={settings.sameDayCutoff || '18:00'}
                onChange={(e) => updateField('sameDayCutoff', e.target.value)}
                className="mt-1 min-h-11"
                required
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Online booking for today closes at this hour.
              </p>
            </div>
          </div>
        </Card>

        {/* Property Conduct & Requirements */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold">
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
                <p className="text-xs text-muted-foreground">
                  Permit children and infants to stay with families.
                </p>
              </div>
              <Switch
                id="childrenSwitch"
                checked={settings.childrenAllowed ?? true}
                onCheckedChange={(val) => updateField('childrenAllowed', val)}
              />
            </div>

            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <Label
                  htmlFor="petsSwitch"
                  className="text-small font-semibold"
                >
                  Pets Allowed
                </Label>
                <p className="text-xs text-muted-foreground">
                  Allow domestic pets inside suites or designated rooms.
                </p>
              </div>
              <Switch
                id="petsSwitch"
                checked={settings.petsAllowed ?? false}
                onCheckedChange={(val) => updateField('petsAllowed', val)}
              />
            </div>

            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <Label htmlFor="idSwitch" className="text-small font-semibold">
                  Government ID Required at Check-in
                </Label>
                <p className="text-xs text-muted-foreground">
                  Enforce valid passport, NIMC slip or driver license
                  presentation on arrival.
                </p>
              </div>
              <Switch
                id="idSwitch"
                checked={settings.idRequiredAtCheckIn ?? true}
                onCheckedChange={(val) =>
                  updateField('idRequiredAtCheckIn', val)
                }
              />
            </div>

            <div>
              <Label htmlFor="smokingSelect">Smoking Policy</Label>
              <Select
                value={settings.smokingPolicy || 'non_smoking'}
                onValueChange={(val) =>
                  val && updateField('smokingPolicy', val)
                }
              >
                <SelectTrigger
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
            </div>
          </div>
        </Card>

        {/* House Rules List */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">
                House Rules
              </h2>
              <p className="text-small text-muted-foreground">
                Displayed to guests during checkout and in confirmation emails.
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
                <button
                  type="button"
                  onClick={() => removeHouseRule(idx)}
                  className="inline-flex size-8 items-center justify-center rounded-control text-destructive hover:bg-destructive/10"
                  aria-label="Remove rule"
                >
                  <Trash2 className="size-4" />
                </button>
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

        {/* Save Bar */}
        <SaveBar
          isDirty={isDirty}
          isSaving={isSaving}
          staleError={staleError}
          onSave={handleSave}
          onReviewStale={() => window.location.reload()}
          scopeNote="Applies to new guest quotes and bookings. Existing bookings retain their original rules."
        />
      </form>

      {/* Timezone Change Warning Dialog */}
      <Dialog open={tzModalOpen} onOpenChange={setTzModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 grid size-10 place-items-center rounded-full bg-amber-500/10 text-amber-800">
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

          <div className="space-y-1 rounded-control border-line bg-paper p-3 text-xs text-muted-foreground">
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
