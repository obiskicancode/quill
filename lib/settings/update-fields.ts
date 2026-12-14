import type { z } from 'zod';

import type { HotelSettings, NewHotelSettings } from '@/db/types';
import {
  CancellationSettingsSchema,
  ContactSettingsSchema,
  GeneralSettingsSchema,
  PaymentsSettingsSchema,
  PricingSettingsSchema,
  StayRulesSettingsSchema,
  TrackingSettingsSchema,
} from '@/schemas/settings-admin.schema';

/** Map admin form fields to the existing columns and JSON settings read by guests. */
export function paymentSettingsFields(
  input: z.output<typeof PaymentsSettingsSchema>,
  current: HotelSettings,
): Partial<NewHotelSettings> {
  return {
    allowOnlinePayment:
      input.paymentMode !== 'pay_at_hotel' &&
      input.acceptedMethods.includes('card'),
    allowPayAtHotel: input.acceptedMethods.includes('pay_at_hotel'),
    allowBankTransfer: input.acceptedMethods.includes('bank_transfer'),
    depositBps: input.paymentMode === 'deposit' ? input.depositBps : 0,
    holdMinutes: input.holdMinutes,
    confirmationModeDefault: input.confirmationModeDefault,
    manageSettings: {
      ...objectSettings(current.manageSettings),
      paymentMode: input.paymentMode,
    },
  };
}

export function objectSettings(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function generalSettingsFields(
  input: z.output<typeof GeneralSettingsSchema>,
  current: HotelSettings,
): Partial<NewHotelSettings> {
  const { publicSite, ...fields } = input;
  return publicSite
    ? {
        ...fields,
        siteConfig: { ...objectSettings(current.siteConfig), ...publicSite },
      }
    : fields;
}

export function contactSettingsFields(
  input: z.output<typeof ContactSettingsSchema>,
): Partial<NewHotelSettings> {
  return {
    ...input,
    latitude: input.latitude?.toString() ?? null,
    longitude: input.longitude?.toString() ?? null,
  };
}

export function pricingSettingsFields(
  input: z.output<typeof PricingSettingsSchema>,
  current: HotelSettings,
): Partial<NewHotelSettings> {
  const {
    secondaryCurrency,
    secondaryExchangeRate,
    otherLevyLabel,
    otherLevyMinor,
    ...columns
  } = input;
  return {
    ...columns,
    siteConfig: {
      ...objectSettings(current.siteConfig),
      secondaryCurrency,
      secondaryExchangeRate,
    },
    manageSettings: {
      ...objectSettings(current.manageSettings),
      levyLabel: otherLevyLabel,
      levyMinor: otherLevyMinor,
      levyPercent: 0,
    },
  };
}

export function cancellationSettingsFields(
  input: z.output<typeof CancellationSettingsSchema>,
  current: HotelSettings,
): Partial<NewHotelSettings> {
  const { refundTimelineText, refundPolicyText, noShowPolicyText, ...columns } =
    input;
  const policy = objectSettings(current.policySettings);
  return {
    ...columns,
    guestCancelCutoffHours: input.freeCancellationHours,
    afterDeadlineRule: {
      kind: 'refund_percent',
      percent: input.refundBpsAfterWindow / 100,
    },
    policySettings: {
      ...policy,
      cancellation: {
        ...objectSettings(policy.cancellation),
        policyType: input.cancellationPolicyType,
        freeCancellationHours:
          input.cancellationPolicyType === 'non_refundable'
            ? null
            : input.freeCancellationHours,
        refundPercentAfterWindow: input.refundBpsAfterWindow / 100,
        noShowPolicy: noShowPolicyText,
        refundTimelineText,
        refundPolicyText,
      },
    },
  };
}

export function stayRulesSettingsFields(
  input: z.output<typeof StayRulesSettingsSchema>,
  current: HotelSettings,
): Partial<NewHotelSettings> {
  const policy = objectSettings(current.policySettings);
  return {
    ...input,
    policySettings: {
      ...policy,
      houseRules: {
        ...objectSettings(policy.houseRules),
        checkInTime: input.checkInTime,
        checkOutTime: input.checkOutTime,
        petsAllowed: input.petsAllowed,
        petsNote: input.petsPolicyText ?? '',
        smokingPolicy: input.smokingPolicy,
        idRequiredAtCheckin: input.idRequiredAtCheckIn,
      },
    },
  };
}

export function trackingSettingsFields(
  input: z.output<typeof TrackingSettingsSchema>,
  current: HotelSettings,
): Partial<NewHotelSettings> {
  return {
    analytics: {
      ...objectSettings(current.analytics),
      googleAnalyticsId: input.googleAnalyticsId || null,
      metaPixelId: input.metaPixelId || null,
      provider: input.googleAnalyticsId
        ? 'ga4'
        : input.metaPixelId
          ? 'meta_pixel'
          : 'none',
      measurementId: input.googleAnalyticsId || input.metaPixelId || null,
    },
    siteConfig: {
      ...objectSettings(current.siteConfig),
      targetLanguages: input.targetLanguages,
    },
  };
}
