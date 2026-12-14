import {
  getAdminSettingsChecklistStats,
  type getHotelSettings,
} from '@/lib/db/repositories/settings.repo';
import { isPaymentProviderAvailable } from '@/lib/payments';
import { evaluateGoLiveChecklist } from '@/lib/settings/go-live';
import type { SectionSummary } from '@/types/settings-admin.types';

type Settings = Awaited<ReturnType<typeof getHotelSettings>>;

export async function getAdminSettingsChecklist(settings: Settings) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const stats = await getAdminSettingsChecklistStats(since);
  return evaluateGoLiveChecklist(settings, {
    ...stats,
    onlineProviderConnected: isPaymentProviderAvailable(),
  });
}

export function getAdminSettingsSections(
  settings: NonNullable<Settings>,
): SectionSummary[] {
  return [
    {
      key: 'general',
      title: 'General details',
      description:
        'Brand identity, property name, description and visual assets',
      summary: [
        settings.displayName,
        settings.propertyType,
        settings.yearEstablished && `Established ${settings.yearEstablished}`,
      ]
        .filter(Boolean)
        .join(' • '),
      href: '/admin/settings/general',
    },
    {
      key: 'contact',
      title: 'Contact and location',
      description:
        'Public phone, WhatsApp, location map and social media handles',
      summary: [
        settings.address,
        settings.city,
        settings.country,
        settings.publicEmail,
      ]
        .filter(Boolean)
        .join(' • '),
      href: '/admin/settings/contact',
    },
    {
      key: 'stay-rules',
      title: 'Stay rules',
      description:
        'Check-in/out hours, advance booking limits and house policies',
      summary: `Check-in ${settings.checkInTime} / Check-out ${settings.checkOutTime} • ${settings.timezone}`,
      href: '/admin/settings/stay-rules',
    },
    {
      key: 'pricing',
      title: 'Pricing and tax',
      description: 'Display currencies, VAT rate, service charge and levies',
      summary: `VAT ${(settings.taxBps / 100).toFixed(1)}% • Service charge ${(settings.serviceChargeBps / 100).toFixed(1)}%`,
      href: '/admin/settings/pricing',
    },
    {
      key: 'payments',
      title: 'Payments and confirmation',
      description:
        'Payment modes, online processors, hold timer and receiving bank accounts',
      summary: `Online ${settings.allowOnlinePayment ? 'enabled' : 'disabled'} • Transfers ${settings.allowBankTransfer ? 'accepted' : 'disabled'} • ${settings.holdMinutes}m hold`,
      href: '/admin/settings/payments',
    },
    {
      key: 'cancellation',
      title: 'Cancellation policy',
      description: 'Refund windows, deadline penalties and no-show policies',
      summary: `Policy: ${settings.cancellationPolicyType} (${settings.freeCancellationHours}h free window)`,
      href: '/admin/settings/cancellation',
    },
    {
      key: 'tracking',
      title: 'Tracking and analytics',
      description: 'Google Analytics, Meta pixel IDs and locale preferences',
      summary: 'Analytics and guest consent',
      href: '/admin/settings/tracking',
    },
  ];
}
