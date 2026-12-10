import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  getAdminSettingsChecklistStats,
  getHotelSettings,
} from '@/lib/db/repositories/settings.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  getActivePaymentProviderId,
  isPaymentProviderAvailable,
} from '@/lib/payments';
import { evaluateGoLiveChecklist } from '@/lib/settings/go-live';
import type {
  AdminSettingsOverviewResponse,
  SectionSummary,
} from '@/types/settings-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const settings = await getHotelSettings();
  if (!settings) {
    return apiFail(
      404,
      ERROR_MESSAGES.HOTEL_SETTINGS_NOT_INITIALIZED,
      undefined,
      {
        noCache: true,
      },
    );
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const stats = await getAdminSettingsChecklistStats(thirtyDaysAgo);

  const onlineProviderConnected = isPaymentProviderAvailable();

  const checklist = evaluateGoLiveChecklist(settings, {
    activeRoomTypesWithCoverPhotoCount:
      stats.activeRoomTypesWithCoverPhotoCount,
    onlineProviderConnected,
    activeBankAccountsCount: stats.activeBankAccountsCount,
    policiesPublished: stats.policiesPublished,
    activeAlertEmailRecipientsCount: stats.activeAlertEmailRecipientsCount,
    lastTestEmailSentWithin30Days: stats.lastTestEmailSentWithin30Days,
  });

  const sections: SectionSummary[] = [
    {
      key: 'general',
      title: 'General details',
      description:
        'Brand identity, property name, description and visual assets',
      summary: `${settings.displayName} • ${settings.propertyType || 'Hotel'}`,
      href: '/admin/settings/general',
    },
    {
      key: 'contact',
      title: 'Contact and location',
      description:
        'Public phone, WhatsApp, location map and social media handles',
      summary: `${settings.city}, ${settings.country} • ${settings.publicEmail || 'No email set'}`,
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
      summary: `Mode: ${settings.allowOnlinePayment ? 'Online & Card' : 'Manual only'} • Hold: ${settings.holdMinutes}m`,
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
      summary:
        'Consent-guarded measurement tags and internationalization intent',
      href: '/admin/settings/tracking',
    },
  ];

  const responsePayload: AdminSettingsOverviewResponse = {
    settings: { ...settings, updatedAt: settings.updatedAt.toISOString() },
    checklist,
    sections,
  };

  return apiOk(
    { ...responsePayload, paymentProvider: getActivePaymentProviderId() },
    { noCache: true },
  );
}
