import { z } from 'zod';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { MAX_MENU_LINKS, TRUST_BADGES } from '@/constants/site-navigation';
import { nairaToMinor, percentageToBps } from '@/lib/rate-resolution';
import { normalizePhone } from '@/schemas/checkout.schema';
import { ImageUrlSchema } from '@/schemas/image.schema';

const safeEmail = z
  .string()
  .trim()
  .toLowerCase()
  .email(ERROR_MESSAGES.PLEASE_ENTER_A_VALID_EMAIL_ADDRESS)
  .refine((val) => !/[\r\n\t]/.test(val), ERROR_MESSAGES.EMAIL_LINE_BREAK);

const safeHexColor = z
  .string()
  .trim()
  .regex(
    /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
    ERROR_MESSAGES.MUST_BE_A_VALID_HEX_COLOR_CODE_E_G_0D5C3A,
  );

const allowedMapEmbedHosts = [
  'google.com',
  'maps.google.com',
  'www.google.com',
  'openstreetmap.org',
  'www.openstreetmap.org',
];

const safeEmbedUrl = z
  .string()
  .trim()
  .url(ERROR_MESSAGES.MUST_BE_A_VALID_URL)
  .refine((urlStr) => {
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol !== 'https:') return false;
      return allowedMapEmbedHosts.some(
        (host) =>
          parsed.hostname === host || parsed.hostname.endsWith(`.${host}`),
      );
    } catch {
      return false;
    }
  }, ERROR_MESSAGES.INVALID_MAP_EMBED_URL)
  .optional()
  .nullable()
  .or(z.literal(''));

const safeHttpsUrl = z
  .string()
  .trim()
  .url(ERROR_MESSAGES.MUST_BE_A_VALID_URL)
  .refine(
    (val) => val.startsWith('https://'),
    ERROR_MESSAGES.URL_MUST_USE_HTTPS_PROTOCOL,
  )
  .optional()
  .nullable()
  .or(z.literal(''));

const siteLink = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (/[\\\x00-\x20\x7f]/.test(value)) return false;
    if (value.startsWith('/')) return !value.startsWith('//');
    if (!/^https:\/\//i.test(value)) return false;
    try {
      const url = new URL(value);
      return (
        url.protocol === 'https:' &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, 'Enter a site path starting with / or a full HTTPS link.');

const menuLinks = z
  .array(
    z.object({
      label: z.string().trim().min(1, 'Enter a label.').max(40),
      href: siteLink,
    }),
  )
  .max(MAX_MENU_LINKS)
  .refine(
    (links) => new Set(links.map(({ href }) => href)).size === links.length,
    'Use each destination once per menu.',
  );

const siteOptions = z.object({
  bookingHref: siteLink,
  nav: menuLinks,
  policies: menuLinks,
  trust: z
    .array(
      z.object({
        id: z.enum(TRUST_BADGES.map(({ id }) => id)),
        label: z.string().trim().min(1).max(80),
        enabled: z.boolean(),
      }),
    )
    .max(TRUST_BADGES.length)
    .refine(
      (badges) => new Set(badges.map(({ id }) => id)).size === badges.length,
      'Use each trust badge once.',
    ),
  reviews: z.object({
    rating: z.number().min(1).max(5).nullable(),
    count: z.number().int().min(1).max(2147483647).nullable(),
  }),
});

export const GeneralSettingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, ERROR_MESSAGES.DISPLAY_NAME_IS_REQUIRED)
    .max(200),
  legalName: z.string().trim().max(200).optional().nullable(),
  registrationNumber: z.string().trim().max(100).optional().nullable(),
  tagline: z.string().trim().max(255).optional().nullable(),
  propertyType: z.string().trim().max(50).default('Hotel / Apartment'),
  yearEstablished: z.preprocess(
    (value: string | number | null | undefined) => {
      if (typeof value !== 'string') return value;
      const year = value.trim();
      if (year === '') return null;
      return /^\d+$/.test(year) ? Number(year) : year;
    },
    z
      .number({ error: 'Enter a whole year.' })
      .int('Enter a whole year.')
      .min(1900)
      .max(new Date().getFullYear())
      .nullish(),
  ),
  description: z
    .string()
    .trim()
    .max(500, ERROR_MESSAGES.DESCRIPTION_CANNOT_EXCEED_500_CHARACTERS)
    .optional()
    .nullable(),
  logoUrl: ImageUrlSchema.optional().nullable(),
  logoAlt: z.string().trim().max(255).optional().nullable(),
  faviconUrl: ImageUrlSchema.optional().nullable(),
  primaryColor: safeHexColor.default('#e8a317'),
  secondaryColor: safeHexColor.default('#efede8'),
  heroTitle: z.string().trim().max(255).optional().nullable(),
  heroSubtitle: z.string().trim().max(255).optional().nullable(),
  heroImageUrl: ImageUrlSchema.optional().nullable(),
  heroImageAlt: z.string().trim().max(255).optional().nullable(),
  publicSite: siteOptions.optional(),
});

export const ContactSettingsSchema = z.object({
  address: z.string().trim().min(5, ERROR_MESSAGES.STREET_ADDRESS_IS_REQUIRED),
  city: z.string().trim().min(2, ERROR_MESSAGES.CITY_IS_REQUIRED).max(100),
  state: z.string().trim().max(100).optional().nullable(),
  country: z
    .string()
    .trim()
    .length(2, ERROR_MESSAGES.COUNTRY_CODE_MUST_BE_2_CHARACTERS_E_G_NG)
    .default('NG'),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  googleMapsUrl: safeHttpsUrl,
  googleMapsEmbedUrl: safeEmbedUrl,
  directionsText: z.string().trim().max(1000).optional().nullable(),
  nearestAirportNote: z.string().trim().max(300).optional().nullable(),
  publicPhones: z.array(z.string().trim()).refine((phones) => {
    return phones.every((p) => normalizePhone(p, 'NG') !== null);
  }, ERROR_MESSAGES.ALL_PHONE_NUMBERS_MUST_BE_VALID_E_164_NUMBERS),
  whatsappNumber: z
    .string()
    .trim()
    .refine((num) => {
      if (!num) return true;
      return normalizePhone(num, 'NG') !== null;
    }, ERROR_MESSAGES.INVALID_WHATSAPP_FORMAT),
  whatsappPrefillMessage: z
    .string()
    .trim()
    .max(300, ERROR_MESSAGES.MESSAGE_CANNOT_EXCEED_300_CHARACTERS)
    .default('Hello, I would like to enquire about a room.'),
  publicEmail: safeEmail,
  contactFormRecipient: safeEmail,
  receptionHours: z.string().trim().max(150).default('24 hours / daily'),
  googleReviewsUrl: safeHttpsUrl,
  googleBusinessUrl: safeHttpsUrl,
});

export const StayRulesSettingsSchema = z
  .object({
    timezone: z
      .string()
      .trim()
      .min(1, ERROR_MESSAGES.TIMEZONE_IS_REQUIRED)
      .refine((tz) => {
        try {
          Intl.DateTimeFormat(undefined, { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, ERROR_MESSAGES.INVALID_TIME_ZONE),
    checkInTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, ERROR_MESSAGES.MUST_BE_HH_MM_FORMAT),
    checkOutTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, ERROR_MESSAGES.MUST_BE_HH_MM_FORMAT),
    earlyCheckinPolicy: z.string().trim().max(500).optional().nullable(),
    lateCheckoutPolicy: z.string().trim().max(500).optional().nullable(),
    minNights: z.coerce.number().int().min(1).max(365),
    maxNights: z.coerce.number().int().min(1).max(365),
    maxAdvanceBookingDays: z.coerce.number().int().min(1).max(730).default(365),
    sameDayCutoff: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, ERROR_MESSAGES.MUST_BE_HH_MM_FORMAT)
      .default('18:00'),
    childrenAllowed: z.boolean().default(true),
    petsAllowed: z.boolean().default(false),
    petsPolicyText: z.string().trim().max(500).optional().nullable(),
    smokingPolicy: z
      .enum(['non_smoking', 'designated_areas', 'permitted'])
      .default('non_smoking'),
    idRequiredAtCheckIn: z.boolean().default(true),
    houseRules: z.array(z.string().trim().min(1)).default([]),
  })
  .refine((data) => data.minNights <= data.maxNights, {
    message:
      ERROR_MESSAGES.MINIMUM_NIGHTS_CANNOT_BE_GREATER_THAN_MAXIMUM_NIGHTS,
    path: ['minNights'],
  });

export const PricingSettingsSchema = z.object({
  currency: z.literal('NGN').default('NGN'),
  secondaryCurrency: z.enum(['USD', 'GBP', 'EUR']).optional().nullable(),
  secondaryExchangeRate: z.coerce.number().positive().optional().nullable(),
  priceDisplayIncludesTax: z.boolean().default(false),
  taxBps: z.coerce
    .number()
    .int()
    .min(0)
    .max(10000, ERROR_MESSAGES.TAX_PERCENTAGE_CANNOT_EXCEED_100), // basis points (750 = 7.5%)
  serviceChargeBps: z.coerce
    .number()
    .int()
    .min(0)
    .max(10000, ERROR_MESSAGES.SERVICE_CHARGE_CANNOT_EXCEED_100),
  otherLevyLabel: z.string().trim().max(100).optional().nullable(),
  otherLevyMinor: z.coerce.number().int().min(0).optional().nullable(),
});

export const PaymentsSettingsSchema = z
  .object({
    paymentMode: z.enum(['full', 'deposit', 'pay_at_hotel']),
    depositBps: z.coerce
      .number()
      .int()
      .min(0)
      .max(9900, ERROR_MESSAGES.DEPOSIT_CANNOT_EXCEED_99),
    acceptedMethods: z
      .array(z.enum(['card', 'bank_transfer', 'pay_at_hotel']))
      .min(1, ERROR_MESSAGES.SELECT_AT_LEAST_ONE_ACCEPTED_METHOD),
    onlineProvider: z
      .enum(['paystack', 'flutterwave', 'stripe'])
      .default('paystack'),
    confirmationModeDefault: z
      .enum(['instant', 'manual_approval'])
      .default('instant'),
    holdMinutes: z.coerce.number().int().min(5).max(60).default(15),
  })
  .refine((data) => data.paymentMode !== 'deposit' || data.depositBps >= 100, {
    message: ERROR_MESSAGES.DEPOSIT_MUST_BE_AT_LEAST_1,
    path: ['depositBps'],
  })
  .refine(
    (data) => {
      if (
        data.paymentMode === 'pay_at_hotel' &&
        !data.acceptedMethods.includes('pay_at_hotel')
      ) {
        return false;
      }
      return true;
    },
    {
      message: ERROR_MESSAGES.PAY_AT_HOTEL_REQUIRED,
      path: ['acceptedMethods'],
    },
  );

export const CancellationSettingsSchema = z.object({
  cancellationPolicyType: z.enum([
    'flexible',
    'moderate',
    'strict',
    'non_refundable',
    'custom',
  ]),
  freeCancellationHours: z.coerce.number().int().min(0).max(720).default(48),
  refundBpsAfterWindow: z.coerce.number().int().min(0).max(10000).default(0),
  refundTimelineText: z
    .string()
    .trim()
    .max(500)
    .default('Refunds are processed within 5-10 business days.'),
  refundPolicyText: z.string().trim().max(2000).optional().nullable(),
  noShowPolicyText: z
    .string()
    .trim()
    .max(1000)
    .default('No-shows are charged 100% of the booking total.'),
});

export const TrackingSettingsSchema = z.object({
  googleAnalyticsId: z
    .string()
    .trim()
    .regex(
      /^G-[A-Z0-9]+$/,
      ERROR_MESSAGES.GOOGLE_ANALYTICS_ID_MUST_MATCH_PATTERN_G_XXXXXXXX,
    )
    .optional()
    .nullable()
    .or(z.literal('')),
  metaPixelId: z
    .string()
    .trim()
    .regex(
      /^\d{8,20}$/,
      ERROR_MESSAGES.META_PIXEL_ID_MUST_BE_NUMERIC_8_TO_20_DIGITS,
    )
    .optional()
    .nullable()
    .or(z.literal('')),
  targetLanguages: z
    .array(z.enum(['en', 'fr', 'es', 'de', 'zh', 'ar']))
    .refine(
      (values) => values.includes('en'),
      ERROR_MESSAGES.ENGLISH_MUST_REMAIN_ENABLED,
    )
    .default(['en']),
});

export const BankAccountInputSchema = z.object({
  bankName: z
    .string()
    .trim()
    .min(2, ERROR_MESSAGES.BANK_NAME_IS_REQUIRED)
    .max(150),
  accountName: z
    .string()
    .trim()
    .min(2, ERROR_MESSAGES.ACCOUNT_NAME_IS_REQUIRED)
    .max(200),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, ERROR_MESSAGES.ACCOUNT_NUMBER_MUST_BE_EXACTLY_10_DIGITS),
  sortCode: z.string().trim().max(20).optional().nullable(),
  iban: z.string().trim().max(50).optional().nullable(),
  swiftBic: z.string().trim().max(20).optional().nullable(),
  currency: z.string().trim().length(3).default('NGN'),
  instructions: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export const BankAccountUpdateSchema = BankAccountInputSchema.partial().extend({
  currency: z.string().trim().length(3).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

export const SocialLinkInputSchema = z.object({
  platform: z.enum([
    'instagram',
    'facebook',
    'tiktok',
    'x',
    'youtube',
    'tripadvisor',
    'linkedin',
  ]),
  url: safeHttpsUrl.and(z.string().min(1, ERROR_MESSAGES.URL_IS_REQUIRED)),
  label: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export const SocialLinkUpdateSchema = SocialLinkInputSchema.partial().extend({
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

export const RecipientInputSchema = z
  .object({
    channel: z.enum(['email', 'whatsapp', 'sms']),
    destination: z
      .string()
      .trim()
      .min(3, ERROR_MESSAGES.DESTINATION_IS_REQUIRED),
    label: z.string().trim().max(100).optional().nullable(),
    receivesBookings: z.boolean().default(true),
    receivesEnquiries: z.boolean().default(true),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'email') {
      const res = safeEmail.safeParse(data.destination);
      if (!res.success) {
        ctx.addIssue({
          code: ERROR_CODES.VALIDATION_CUSTOM,
          path: ['destination'],
          message: ERROR_MESSAGES.EMAIL_SINGLE_LINE,
        });
      }
    } else {
      const norm = normalizePhone(data.destination, 'NG');
      if (!norm) {
        ctx.addIssue({
          code: ERROR_CODES.VALIDATION_CUSTOM,
          path: ['destination'],
          message: ERROR_MESSAGES.PHONE_COUNTRY_CODE_REQUIRED,
        });
      }
    }
  });

/** Supported cancellation rules saved on current bookings. */
export const AfterDeadlineRuleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('first_night') }),
  z.object({ kind: z.literal('full') }),
  z.object({
    kind: z.literal('refund_percent'),
    percent: z.number().min(0).max(100),
  }),
]);

// Editor values keep display units separate from validated API units.
export const GeneralSettingsFormSchema = z
  .object({
    settings: GeneralSettingsSchema.omit({
      heroTitle: true,
      heroSubtitle: true,
      heroImageUrl: true,
      heroImageAlt: true,
    }),
  })
  .transform(({ settings }) => settings);
export const ContactSettingsFormSchema = z
  .object({
    settings: ContactSettingsSchema.extend({
      latitude: z.number().nullable().optional(),
      longitude: z.number().nullable().optional(),
      publicPhones: z.array(z.string()).optional(),
    }),
    publicPhones: z.array(z.string()),
  })
  .transform(({ settings, publicPhones }) => ({
    ...settings,
    publicPhones: publicPhones
      .filter((phone) => phone.trim())
      .map((phone) => normalizePhone(phone, 'NG') ?? phone),
  }))
  .transform((value, ctx) => {
    const parsed = ContactSettingsSchema.safeParse(value);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        ctx.addIssue({
          ...issue,
          path:
            issue.path[0] === 'houseRules' || issue.path[0] === 'publicPhones'
              ? issue.path
              : ['settings', ...issue.path],
        });
      return z.NEVER;
    }
    return parsed.data;
  });
export const StayRulesFormSchema = z
  .object({
    settings: z.object({
      ...StayRulesSettingsSchema.shape,
      minNights: z.number(),
      maxNights: z.number(),
      maxAdvanceBookingDays: z.number().optional(),
    }),
    houseRules: z.array(z.string()),
  })
  .transform(({ settings, houseRules }) => ({ ...settings, houseRules }))
  .transform((value, ctx) => {
    const parsed = StayRulesSettingsSchema.safeParse(value);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        ctx.addIssue({
          ...issue,
          path:
            issue.path[0] === 'houseRules' || issue.path[0] === 'publicPhones'
              ? issue.path
              : ['settings', ...issue.path],
        });
      return z.NEVER;
    }
    return parsed.data;
  });
export const PricingSettingsFormSchema = z
  .object({
    taxPercent: z.number(),
    serviceChargePercent: z.number(),
    priceIncludesTax: z.boolean(),
    secondaryCurrency: z.string(),
    secondaryRate: z.string(),
    otherLevyLabel: z.string(),
    otherLevyNaira: z.string(),
  })
  .transform((values) => ({
    currency: 'NGN' as const,
    taxBps: percentageToBps(values.taxPercent),
    serviceChargeBps: percentageToBps(values.serviceChargePercent),
    priceDisplayIncludesTax: values.priceIncludesTax,
    secondaryCurrency:
      values.secondaryCurrency === 'none' ? null : values.secondaryCurrency,
    secondaryExchangeRate: values.secondaryRate
      ? Number(values.secondaryRate)
      : null,
    otherLevyLabel: values.otherLevyLabel || null,
    otherLevyMinor: values.otherLevyNaira
      ? nairaToMinor(values.otherLevyNaira)
      : null,
  }))
  .transform((value, ctx) => {
    const parsed = PricingSettingsSchema.safeParse(value);
    const fieldNames: { [field: string]: string } = {
      taxBps: 'taxPercent',
      serviceChargeBps: 'serviceChargePercent',
      priceDisplayIncludesTax: 'priceIncludesTax',
      secondaryExchangeRate: 'secondaryRate',
      otherLevyMinor: 'otherLevyNaira',
    };
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        ctx.addIssue({
          ...issue,
          path: [
            fieldNames[String(issue.path[0])] ?? issue.path[0],
            ...issue.path.slice(1),
          ],
        });
      return z.NEVER;
    }
    return parsed.data;
  });
export const PaymentsSettingsFormSchema = z
  .object({
    paymentMode: z.enum(['full', 'deposit', 'pay_at_hotel']),
    depositPercent: z.number(),
    allowCard: z.boolean(),
    allowTransfer: z.boolean(),
    allowPayAtHotel: z.boolean(),
    onlineProvider: z.enum(['paystack', 'flutterwave', 'stripe']),
    confirmationMode: z.enum(['instant', 'manual_approval']),
    holdMinutes: z.number(),
  })
  .transform((values) => ({
    paymentMode: values.paymentMode,
    depositBps:
      values.paymentMode === 'deposit'
        ? percentageToBps(values.depositPercent)
        : 0,
    acceptedMethods: [
      ...(values.allowCard ? ['card' as const] : []),
      ...(values.allowTransfer ? ['bank_transfer' as const] : []),
      ...(values.allowPayAtHotel ? ['pay_at_hotel' as const] : []),
    ],
    onlineProvider: values.onlineProvider,
    confirmationModeDefault: values.confirmationMode,
    holdMinutes: values.holdMinutes,
  }))
  .transform((value, ctx) => {
    const parsed = PaymentsSettingsSchema.safeParse(value);
    const fieldNames: { [field: string]: string } = {
      depositBps: 'depositPercent',
      acceptedMethods: 'allowCard',
      confirmationModeDefault: 'confirmationMode',
    };
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        ctx.addIssue({
          ...issue,
          path: [
            fieldNames[String(issue.path[0])] ?? issue.path[0],
            ...issue.path.slice(1),
          ],
        });
      return z.NEVER;
    }
    return parsed.data;
  });
export const CancellationSettingsFormSchema = z
  .object({
    policyType: z.enum([
      'flexible',
      'moderate',
      'strict',
      'non_refundable',
      'custom',
    ]),
    freeHours: z.number(),
    refundPercent: z.number(),
    refundTimeline: z.string(),
    refundPolicyText: z.string(),
    noShowPolicy: z.string(),
  })
  .transform((values) => ({
    cancellationPolicyType: values.policyType,
    freeCancellationHours: values.freeHours,
    refundBpsAfterWindow: percentageToBps(values.refundPercent),
    refundTimelineText: values.refundTimeline,
    refundPolicyText: values.refundPolicyText || null,
    noShowPolicyText: values.noShowPolicy,
  }))
  .transform((value, ctx) => {
    const parsed = CancellationSettingsSchema.safeParse(value);
    const fieldNames: { [field: string]: string } = {
      cancellationPolicyType: 'policyType',
      freeCancellationHours: 'freeHours',
      refundBpsAfterWindow: 'refundPercent',
      refundTimelineText: 'refundTimeline',
      noShowPolicyText: 'noShowPolicy',
    };
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        ctx.addIssue({
          ...issue,
          path: [
            fieldNames[String(issue.path[0])] ?? issue.path[0],
            ...issue.path.slice(1),
          ],
        });
      return z.NEVER;
    }
    return parsed.data;
  });
export const TrackingSettingsFormSchema = z
  .object({
    gaId: z.string(),
    pixelId: z.string(),
    selectedLanguages: z.array(z.string()),
  })
  .transform((values) => ({
    googleAnalyticsId: values.gaId || null,
    metaPixelId: values.pixelId || null,
    targetLanguages: values.selectedLanguages,
  }))
  .transform((value, ctx) => {
    const parsed = TrackingSettingsSchema.safeParse(value);
    const fieldNames: { [field: string]: string } = {
      googleAnalyticsId: 'gaId',
      metaPixelId: 'pixelId',
      targetLanguages: 'selectedLanguages',
    };
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        ctx.addIssue({
          ...issue,
          path: [
            fieldNames[String(issue.path[0])] ?? issue.path[0],
            ...issue.path.slice(1),
          ],
        });
      return z.NEVER;
    }
    return parsed.data;
  });

export function paymentsSettingsFormSchema(hasActiveBankAccount: boolean) {
  return PaymentsSettingsFormSchema.superRefine((values, ctx) => {
    if (
      values.acceptedMethods.includes('bank_transfer') &&
      !hasActiveBankAccount
    )
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['allowTransfer'],
        message: ERROR_MESSAGES.ACTIVE_TRANSFER_ACCOUNT_REQUIRED,
      });
  });
}
