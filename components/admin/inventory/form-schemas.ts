import { z } from 'zod';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { nairaToMinor } from '@/lib/rate-resolution';
import {
  AmenityInputSchema,
  ExtraInputSchema,
  ImageUpdateSchema,
  RateAdjustmentTypeSchema,
  RateRuleFieldsSchema,
  RoomStatusSchema,
  RoomTypeInputSchema,
  RoomUnitInputSchema,
} from '@/schemas/inventory.schema';
import { pricingQuoteSchema } from '@/schemas/quote.schema';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function keyify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, '')
    .replace(/[\s-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const amenityFormSchema = AmenityInputSchema.omit({
  sortOrder: true,
})
  .extend({
    label: z
      .string()
      .trim()
      .min(1, ERROR_MESSAGES.AMENITY_LABEL_REQUIRED)
      .max(100),
    key: z.string().trim().max(50).default(''),
    description: z.string().default(''),
  })
  .superRefine((data, ctx) => {
    const cleaned = data.key || keyify(data.label);
    if (!/^[a-z0-9_]+$/.test(cleaned)) {
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['key'],
        message: ERROR_MESSAGES.KEY_PATTERN_INVALID,
      });
    }
  })
  .transform((data) => ({
    ...data,
    key: data.key || keyify(data.label),
    description: data.description.trim() || null,
  }));

export const extraFormSchema = ExtraInputSchema.omit({
  sortOrder: true,
  priceMinor: true,
})
  .extend({
    name: z.string().trim().min(1, ERROR_MESSAGES.EXTRA_NAME_REQUIRED).max(150),
    slug: z.string().trim().max(150).default(''),
    description: z.string().default(''),
    priceNaira: z.string().default(''),
    maxQuantity: z
      .number()
      .int()
      .min(1, ERROR_MESSAGES.MAX_QUANTITY_MIN_ONE)
      .default(10),
  })
  .superRefine((data, ctx) => {
    const slug = data.slug || slugify(data.name);
    if (!slugRegex.test(slug)) {
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['slug'],
        message: ERROR_MESSAGES.SLUG_PATTERN_INVALID,
      });
    }
  })
  .transform((data) => ({
    ...data,
    slug: data.slug || slugify(data.name),
    description: data.description.trim() || null,
  }));

export const rateRuleFormSchema = RateRuleFieldsSchema.omit({
  adjustmentValue: true,
  roomTypeId: true,
  minNights: true,
  maxNights: true,
})
  .extend({
    roomTypeId: z.union([z.literal(''), z.uuid()]).nullish(),
    name: z.string().trim().min(1, ERROR_MESSAGES.RULE_NAME_REQUIRED).max(150),
    startDate: z
      .string()
      .min(1, ERROR_MESSAGES.START_END_DATES_REQUIRED)
      .regex(dateRegex, ERROR_MESSAGES.DATE_FORMAT_REQUIRED),
    endDate: z
      .string()
      .min(1, ERROR_MESSAGES.START_END_DATES_REQUIRED)
      .regex(dateRegex, ERROR_MESSAGES.DATE_FORMAT_REQUIRED),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).nullable().optional(),
    adjustmentType: RateAdjustmentTypeSchema,
    adjustmentInput: z.string().default('20'),
    minNights: z.string().default(''),
    maxNights: z.string().default(''),
    priority: z.number().int().default(0),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: ERROR_MESSAGES.END_DATE_ON_OR_AFTER_START,
    path: ['endDate'],
  })
  .superRefine((data, ctx) => {
    const raw = data.adjustmentInput.trim();
    const decimal = /^-?\d+(?:\.\d{1,2})?$/;
    const money = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;
    const pct = data.adjustmentType === 'percent_markup';
    const value = Number(raw.replace(/,/g, ''));
    const min = pct
      ? -100
      : data.adjustmentType === 'fixed_price'
        ? 0
        : -21_474_836.48;
    if (
      !(pct ? decimal : money).test(raw) ||
      value < min ||
      value > 21_474_836.47
    ) {
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['adjustmentInput'],
        message: pct
          ? 'Enter a valid percentage (minimum -100%).'
          : 'Enter a valid naira amount.',
      });
    }
    for (const key of ['minNights', 'maxNights'] as const) {
      if (
        data[key] &&
        (!/^\d+$/.test(data[key]) ||
          Number(data[key]) < 1 ||
          Number(data[key]) > 32767)
      ) {
        ctx.addIssue({
          code: ERROR_CODES.VALIDATION_CUSTOM,
          path: [key],
          message: 'Enter a whole number from 1 to 32,767.',
        });
      }
    }
    if (
      data.minNights &&
      data.maxNights &&
      Number(data.minNights) > Number(data.maxNights)
    ) {
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['maxNights'],
        message: 'Maximum stay cannot be shorter than minimum stay.',
      });
    }
  })
  .transform((data) => {
    const adjustmentValue = Math.round(
      Number(data.adjustmentInput.trim().replace(/,/g, '')) * 100,
    );
    const { adjustmentInput, ...rest } = data;
    void adjustmentInput;
    return {
      ...rest,
      roomTypeId: data.roomTypeId?.trim() ? data.roomTypeId : null,
      daysOfWeek:
        data.daysOfWeek && data.daysOfWeek.length > 0 ? data.daysOfWeek : null,
      adjustmentValue,
      minNights: data.minNights ? parseInt(data.minNights, 10) : null,
      maxNights: data.maxNights ? parseInt(data.maxNights, 10) : null,
    };
  });

export const roomTypeDetailsFormSchema = RoomTypeInputSchema.omit({
  sizeSqm: true,
  extraBedPriceMinor: true,
  basePriceMinor: true,
  weekendPriceMinor: true,
  unlockSlugConfirmed: true,
})
  .extend({
    sizeSqm: z.string().default(''),
    extraBedPriceNaira: z.string().default('0'),
    basePriceNaira: z.string().default(''),
    weekendPriceNaira: z.string().default(''),
  })
  .superRefine((data, ctx) => {
    if (nairaToMinor(data.basePriceNaira) <= 0) {
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['basePriceNaira'],
        message: ERROR_MESSAGES.BASE_PRICE_MUST_BE_POSITIVE,
      });
    }
  })
  .transform((data) => {
    const { basePriceNaira, weekendPriceNaira, extraBedPriceNaira, ...rest } =
      data;
    return {
      ...rest,
      description: data.description?.trim() || null,
      shortDescription: data.shortDescription?.trim() || null,
      bedConfig: data.bedConfig?.trim() || null,
      sizeSqm: data.sizeSqm ? parseFloat(data.sizeSqm) : null,
      extraBedPriceMinor: data.extraBedAvailable
        ? nairaToMinor(extraBedPriceNaira)
        : null,
      basePriceMinor: nairaToMinor(basePriceNaira),
      weekendPriceMinor: weekendPriceNaira.trim()
        ? nairaToMinor(weekendPriceNaira)
        : null,
      viewNotes: data.viewNotes?.trim() || null,
      metaTitle: data.metaTitle?.trim() || null,
      metaDescription: data.metaDescription?.trim() || null,
    };
  });

export const roomUnitFormSchema = RoomUnitInputSchema.omit({
  isActive: true,
})
  .extend({
    roomNumber: z
      .string()
      .trim()
      .min(1, ERROR_MESSAGES.ROOM_NUMBER_REQUIRED)
      .max(20),
    floor: z.string().default(''),
    status: RoomStatusSchema,
    notes: z.string().default(''),
  })
  .transform((data) => ({
    ...data,
    floor: data.floor.trim() || null,
    notes: data.notes.trim() || null,
    isActive: data.status === 'active',
  }));

export const photoUploadFormSchema = z.object({
  file: z.custom<File | null>(
    (value) => value === null || value instanceof File,
  ),
  altText: z
    .string()
    .trim()
    .min(1, ERROR_MESSAGES.ALT_TEXT_REQUIRED_PUBLISHING)
    .max(255),
  caption: z.string().default(''),
});

export const photoEditFormSchema = ImageUpdateSchema.omit({
  isCover: true,
  sortOrder: true,
})
  .extend({
    altText: z
      .string()
      .trim()
      .min(1, ERROR_MESSAGES.ALT_TEXT_REQUIRED)
      .max(255),
    caption: z.string().default(''),
  })
  .transform((data) => ({
    ...data,
    caption: data.caption.trim() || null,
  }));

export const priceQuoteFormSchema = pricingQuoteSchema
  .omit({ roomTypeId: true })
  .extend({
    adults: z.number().int().min(1).default(2),
    children: z.number().int().min(0).default(0),
    extraBed: z.boolean().default(false),
  });
