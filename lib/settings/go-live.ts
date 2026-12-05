import type { HotelSettings } from '@/db/types';
import type {
  GoLiveChecklistItem,
  GoLiveChecklistResult,
  GoLiveStats,
} from '@/types/settings-admin.types';

export type { GoLiveStats } from '@/types/settings-admin.types';

export function evaluateGoLiveChecklist(
  settings: Partial<HotelSettings> | null,
  stats: GoLiveStats,
): GoLiveChecklistResult {
  const items: GoLiveChecklistItem[] = [
    {
      id: 'contact_details',
      label: 'Hotel contact details',
      isReady: Boolean(
        settings?.address &&
        settings.city &&
        settings.publicEmail &&
        settings.publicPhones &&
        settings.publicPhones.length > 0 &&
        settings.whatsappNumber,
      ),
      fixHref: '/admin/settings/contact',
      fixLabel: 'Complete contact details',
      details:
        'Address, city, public phone, WhatsApp number, and public email must be set.',
    },
    {
      id: 'checkin_checkout',
      label: 'Check-in and check-out times',
      isReady: Boolean(settings?.checkInTime && settings.checkOutTime),
      fixHref: '/admin/settings/stay-rules',
      fixLabel: 'Set stay times',
      details:
        'Standard check-in and check-out hours configured for guest bookings.',
    },
    {
      id: 'pricing_tax',
      label: 'Tax and service charge confirmed',
      isReady:
        typeof settings?.taxBps === 'number' &&
        typeof settings?.serviceChargeBps === 'number',
      fixHref: '/admin/settings/pricing',
      fixLabel: 'Review tax settings',
      details:
        'VAT percentage and service charges confirmed (0% explicitly confirmed counts).',
    },
    {
      id: 'active_room_type',
      label: 'Active room type with cover photo',
      isReady: stats.activeRoomTypesWithCoverPhotoCount > 0,
      fixHref: '/admin/rooms',
      fixLabel: 'Manage room types',
      details:
        'At least one active bookable room type with a cover photo and alt text.',
    },
    {
      id: 'payment_methods',
      label: 'Payment methods & accounts configured',
      isReady: (() => {
        const takesOnline = settings?.allowOnlinePayment !== false;
        const takesBank = settings?.allowBankTransfer !== false;
        if (takesOnline && !stats.onlineProviderConnected) return false;
        if (takesBank && stats.activeBankAccountsCount === 0) return false;
        return true;
      })(),
      fixHref: '/admin/settings/payments',
      fixLabel: 'Configure payments',
      details:
        'Online provider connected if online payment is enabled, and bank account active if transfer is accepted.',
    },
    {
      id: 'cancellation_policy',
      label: 'Cancellation policy configured',
      isReady: Boolean(settings?.cancellationPolicyType),
      fixHref: '/admin/settings/cancellation',
      fixLabel: 'Set cancellation policy',
      details:
        'A defined cancellation policy (flexible, moderate, strict, or custom).',
    },
    {
      id: 'legal_pages',
      label: 'Terms, privacy, and policy pages published',
      isReady: stats.policiesPublished,
      fixHref: '/admin/content',
      fixLabel: 'Check policy pages',
      details:
        'Terms of service, privacy policy, and guest rules are published.',
    },
    {
      id: 'alert_recipients',
      label: 'Notification recipient active for booking alerts',
      isReady: stats.activeAlertEmailRecipientsCount > 0,
      fixHref: '/admin/settings/notifications/recipients',
      fixLabel: 'Add alert recipient',
      details:
        'At least one active email recipient receiving booking and enquiry alerts.',
    },
    {
      id: 'test_email',
      label: 'Email sending verified (last 30 days)',
      isReady: stats.lastTestEmailSentWithin30Days,
      fixHref: '/admin/settings/notifications',
      fixLabel: 'Send test email',
      details:
        'A test notification email was sent successfully within the last 30 days.',
    },
  ];

  const readyCount = items.filter((item) => item.isReady).length;
  const totalCount = items.length;

  return {
    readyCount,
    totalCount,
    isFullyReady: readyCount === totalCount,
    items,
  };
}
