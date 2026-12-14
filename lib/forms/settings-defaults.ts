import {
  DEFAULT_BOOKING_LINK,
  DEFAULT_NAVIGATION,
  DEFAULT_POLICY_LINKS,
  TRUST_BADGES,
} from '@/constants/site-navigation';
import { bpsToPercentage } from '@/lib/rate-resolution';
import { objectSettings } from '@/lib/settings/update-fields';
import { StayRulesSettingsSchema } from '@/schemas/settings-admin.schema';
import type {
  AdminSettingsData,
  CancellationSettingsFormInput,
  ContactSettingsFormInput,
  GeneralSettingsFormInput,
  PaymentsSettingsFormInput,
  PricingSettingsFormInput,
  StayRulesFormInput,
  TrackingSettingsFormInput,
} from '@/types/settings-admin.types';
import type { SiteConfig } from '@/types/site.types';

export function generalSettingsDefaults(
  data: AdminSettingsData,
): GeneralSettingsFormInput {
  const s = data.settings;
  const stored = s.siteConfig as Partial<SiteConfig> | null;
  return {
    settings: {
      ...s,
      propertyType: s.propertyType ?? 'Hotel / Apartment',
      primaryColor: s.primaryColor ?? '#e8a317',
      secondaryColor: s.secondaryColor ?? '#efede8',
      publicSite: {
        bookingHref: stored?.bookingHref?.trim() || DEFAULT_BOOKING_LINK,
        nav: stored?.nav ?? DEFAULT_NAVIGATION,
        policies: stored?.policies ?? DEFAULT_POLICY_LINKS,
        trust: TRUST_BADGES.map(
          (badge) =>
            stored?.trust?.find(({ id }) => id === badge.id) ?? {
              ...badge,
              enabled: false,
            },
        ),
        reviews: {
          rating: stored?.reviews?.rating ?? null,
          count: stored?.reviews?.count ?? null,
        },
      },
    },
  };
}
export function contactSettingsDefaults(
  data: AdminSettingsData,
): ContactSettingsFormInput {
  const s = data.settings;
  return {
    settings: {
      ...s,
      latitude: s.latitude === null ? null : Number(s.latitude),
      longitude: s.longitude === null ? null : Number(s.longitude),
      publicEmail: s.publicEmail ?? '',
      contactFormRecipient: s.contactFormRecipient ?? '',
      whatsappNumber: s.whatsappNumber ?? '',
      receptionHours: s.receptionHours ?? '24 hours / daily',
      whatsappPrefillMessage:
        s.whatsappPrefillMessage ??
        'Hello, I would like to enquire about a room.',
    },
    publicPhones: s.publicPhones ?? [],
  };
}
export function stayRulesDefaults(data: AdminSettingsData): StayRulesFormInput {
  const s = data.settings;
  return {
    settings: {
      ...s,
      checkInTime: s.checkInTime.slice(0, 5),
      checkOutTime: s.checkOutTime.slice(0, 5),
      smokingPolicy: StayRulesSettingsSchema.shape.smokingPolicy.parse(
        s.smokingPolicy,
      ),
    },
    houseRules: s.houseRules ?? [],
  };
}
export function pricingSettingsDefaults(
  data: AdminSettingsData,
): PricingSettingsFormInput {
  const s = data.settings;
  const site = objectSettings(s.siteConfig);
  const checkout = objectSettings(s.manageSettings);
  return {
    taxPercent: bpsToPercentage(s.taxBps ?? 750),
    serviceChargePercent: bpsToPercentage(s.serviceChargeBps ?? 0),
    priceIncludesTax: Boolean(s.priceDisplayIncludesTax),
    secondaryCurrency:
      typeof site.secondaryCurrency === 'string'
        ? site.secondaryCurrency
        : 'none',
    secondaryRate:
      typeof site.secondaryExchangeRate === 'number'
        ? String(site.secondaryExchangeRate)
        : '',
    otherLevyLabel:
      typeof checkout.levyLabel === 'string' ? checkout.levyLabel : '',
    otherLevyNaira:
      typeof checkout.levyMinor === 'number' && checkout.levyMinor > 0
        ? String(checkout.levyMinor / 100)
        : '',
  };
}
export function paymentsSettingsDefaults(
  data: AdminSettingsData,
): PaymentsSettingsFormInput {
  const s = data.settings;
  const mode = objectSettings(s.manageSettings).paymentMode;
  return {
    paymentMode: mode === 'pay_at_hotel' || mode === 'deposit' ? mode : 'full',
    depositPercent: mode === 'deposit' ? bpsToPercentage(s.depositBps) : 30,
    allowCard: Boolean(s.allowOnlinePayment),
    allowTransfer: Boolean(s.allowBankTransfer),
    allowPayAtHotel: Boolean(s.allowPayAtHotel),
    onlineProvider: data.paymentProvider,
    confirmationMode:
      s.confirmationModeDefault === 'manual_approval'
        ? 'manual_approval'
        : 'instant',
    holdMinutes: s.holdMinutes ?? 15,
  };
}
export function cancellationSettingsDefaults(
  data: AdminSettingsData,
): CancellationSettingsFormInput {
  const s = data.settings;
  const cancellation = objectSettings(
    objectSettings(s.policySettings).cancellation,
  );
  const policy = s.cancellationPolicyType;
  return {
    policyType:
      policy === 'flexible' ||
      policy === 'strict' ||
      policy === 'non_refundable' ||
      policy === 'custom'
        ? policy
        : 'moderate',
    freeHours: s.freeCancellationHours ?? 48,
    refundPercent: bpsToPercentage(s.refundBpsAfterWindow ?? 0),
    refundTimeline:
      typeof cancellation.refundTimelineText === 'string'
        ? cancellation.refundTimelineText
        : 'Refunds are processed within 5-10 business days.',
    refundPolicyText:
      typeof cancellation.refundPolicyText === 'string'
        ? cancellation.refundPolicyText
        : '',
    noShowPolicy:
      typeof cancellation.noShowPolicy === 'string'
        ? cancellation.noShowPolicy
        : 'No-shows are charged 100% of the total reservation cost.',
  };
}
export function trackingSettingsDefaults(
  data: AdminSettingsData,
): TrackingSettingsFormInput {
  const s = data.settings;
  const analytics = objectSettings(s.analytics);
  const site = objectSettings(s.siteConfig);
  return {
    gaId:
      typeof analytics.googleAnalyticsId === 'string'
        ? analytics.googleAnalyticsId
        : '',
    pixelId:
      typeof analytics.metaPixelId === 'string' ? analytics.metaPixelId : '',
    selectedLanguages: Array.isArray(site.targetLanguages)
      ? site.targetLanguages.filter(
          (value): value is string => typeof value === 'string',
        )
      : ['en'],
  };
}
