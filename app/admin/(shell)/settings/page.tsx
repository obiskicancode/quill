import Link from 'next/link';
import {
  ArrowRight,
  Building,
  CreditCard,
  FileText,
  Globe,
  MapPin,
  Percent,
  ShieldAlert,
} from 'lucide-react';

import { PageHeader } from '@/components/admin/PageHeader';
import { GoLiveChecklist } from '@/components/admin/settings/GoLiveChecklist';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Card } from '@/components/ui/card';
import { requireAdminPage } from '@/lib/auth/guards';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import {
  getAdminSettingsChecklist,
  getAdminSettingsSections,
} from '@/lib/settings/admin-overview';
import type { SettingsSectionKey } from '@/types/settings-admin.types';

export const metadata = {
  title: 'Hotel Settings & Notifications | Admin',
};

const sectionIcons: Record<SettingsSectionKey, typeof Building> = {
  general: Building,
  contact: MapPin,
  'stay-rules': FileText,
  pricing: Percent,
  payments: CreditCard,
  cancellation: ShieldAlert,
  tracking: Globe,
};

export default async function SettingsOverviewPage() {
  await requireAdminPage('settings.hotel.manage');

  const settings = await getHotelSettings();
  const checklist = await getAdminSettingsChecklist(settings);
  const sections = settings ? getAdminSettingsSections(settings) : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Hotel Settings" />

      <SettingsNav />

      <GoLiveChecklist checklist={checklist} />

      {sections.length > 0 && (
        <div>
          <h2 className="mb-3 font-display text-h3 font-semibold">
            Settings Areas
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map((c) => {
              const Icon = sectionIcons[c.key];
              return (
                <Card
                  key={c.href}
                  className="flex flex-col justify-between rounded-card border border-line bg-card p-5 shadow-xs transition-shadow hover:shadow-xs"
                >
                  <div>
                    <div className="grid size-10 place-items-center rounded-control bg-primary/10 text-brand-ink">
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <h3 className="mt-3 font-display text-body font-semibold">
                      {c.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-small text-muted-foreground">
                      {c.summary}
                    </p>
                  </div>

                  <Link
                    href={c.href}
                    className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-brand-ink hover:underline"
                  >
                    Edit settings
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
