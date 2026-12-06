import Link from 'next/link';
import { and, eq, gte, isNotNull, sql } from 'drizzle-orm';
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
import { db } from '@/db';
import {
  bankAccounts,
  notificationLogs,
  notificationRecipients,
  roomTypes,
} from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { isPaymentProviderAvailable } from '@/lib/payments';
import { evaluateGoLiveChecklist } from '@/lib/settings/go-live';

export const metadata = {
  title: 'Hotel Settings & Notifications | Admin',
};

async function getGoLiveStats(
  settings: Awaited<ReturnType<typeof getHotelSettings>>,
) {
  const [activeRooms] = await db
    .select({ count: sql<number>`count(*)` })
    .from(roomTypes)
    .where(
      and(eq(roomTypes.isActive, true), isNotNull(roomTypes.coverImageUrl)),
    );

  const [activeBanks] = await db
    .select({ count: sql<number>`count(*)` })
    .from(bankAccounts)
    .where(eq(bankAccounts.isActive, true));

  const [activeRecipients] = await db
    .select({ count: sql<number>`count(*)` })
    .from(notificationRecipients)
    .where(
      and(
        eq(notificationRecipients.isActive, true),
        isNotNull(notificationRecipients.email),
      ),
    );

  const [testEmails] = await db
    .select({ count: sql<number>`count(*)` })
    .from(notificationLogs)
    .where(
      and(
        eq(notificationLogs.channel, 'email'),
        eq(notificationLogs.status, 'sent'),
        gte(notificationLogs.createdAt, sql`NOW() - INTERVAL '30 days'`),
      ),
    );

  const onlineProviderConnected = isPaymentProviderAvailable();

  return evaluateGoLiveChecklist(settings, {
    activeRoomTypesWithCoverPhotoCount: Number(activeRooms?.count ?? 0),
    onlineProviderConnected,
    activeBankAccountsCount: Number(activeBanks?.count ?? 0),
    policiesPublished: Boolean(
      settings?.cancellationPolicyType && settings?.description,
    ),
    activeAlertEmailRecipientsCount: Number(activeRecipients?.count ?? 0),
    lastTestEmailSentWithin30Days: Number(testEmails?.count ?? 0) > 0,
  });
}

export default async function SettingsOverviewPage() {
  await requireAdminPage('settings.hotel.manage');

  const settings = await getHotelSettings();
  const checklist = await getGoLiveStats(settings);

  const cards = [
    {
      title: 'General details',
      description: `${settings?.displayName || 'Dela Hotel'} • ${settings?.propertyType || 'Apartment'} • Established ${settings?.yearEstablished || 2024}`,
      href: '/admin/settings/general',
      icon: Building,
    },
    {
      title: 'Contact and location',
      description: `${settings?.address || 'Plot 14 Victoria Island'}, ${settings?.city || 'Lagos'} • ${settings?.publicEmail || 'No email set'}`,
      href: '/admin/settings/contact',
      icon: MapPin,
    },
    {
      title: 'Stay rules',
      description: `Check-in ${settings?.checkInTime || '14:00'} / Check-out ${settings?.checkOutTime || '12:00'} • ${settings?.timezone || 'Africa/Lagos'}`,
      href: '/admin/settings/stay-rules',
      icon: FileText,
    },
    {
      title: 'Pricing and tax',
      description: `VAT ${((settings?.taxBps ?? 750) / 100).toFixed(1)}% • Service charge ${((settings?.serviceChargeBps ?? 0) / 100).toFixed(1)}%`,
      href: '/admin/settings/pricing',
      icon: Percent,
    },
    {
      title: 'Payments and confirmation',
      description: `Online: ${settings?.allowOnlinePayment ? 'Active' : 'Disabled'} • Transfers: ${settings?.allowBankTransfer ? 'Accepted' : 'Disabled'} • Hold: ${settings?.holdMinutes ?? 15}m`,
      href: '/admin/settings/payments',
      icon: CreditCard,
    },
    {
      title: 'Cancellation policy',
      description: `Type: ${settings?.cancellationPolicyType || 'moderate'} (${settings?.freeCancellationHours ?? 48}h free window)`,
      href: '/admin/settings/cancellation',
      icon: ShieldAlert,
    },
    {
      title: 'Tracking and analytics',
      description:
        'Google Analytics 4, Meta Pixel IDs and guest consent configuration',
      href: '/admin/settings/tracking',
      icon: Globe,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hotel Settings"
        description="Configure property rules, pricing, payments, policies and automated notifications."
      />

      <SettingsNav />

      {/* Screen 1: Go-Live Checklist */}
      <GoLiveChecklist checklist={checklist} />

      {/* Settings Area Cards */}
      <div>
        <h2 className="mb-3 font-display text-h3 font-semibold">
          Settings Areas
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Card
                key={c.href}
                className="flex flex-col justify-between rounded-card border border-line bg-card p-5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div>
                  <div className="grid size-10 place-items-center rounded-control bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </div>
                  <h3 className="mt-3 font-display text-base font-semibold">
                    {c.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-small text-muted-foreground">
                    {c.description}
                  </p>
                </div>

                <Link
                  href={c.href}
                  className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-primary hover:underline"
                >
                  Edit settings
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
