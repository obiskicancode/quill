import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { HOME_SECTION_LABELS, type HomeSection } from '@/constants/home';
import { validateMarkdownSecurity } from '@/lib/content/markdown-sanitizer';
import { ImageUrlSchema } from '@/schemas/image.schema';

export const HomeWhyChooseUsItemSchema = z.object({
  icon: z.string().min(1).max(50),
  title: z.string().min(1).max(100),
  text: z.string().min(1).max(255),
});

export const HomeStructuredContentSchema = z.object({
  heroHeading: z.string().trim().min(1).max(200).optional(),
  heroText: z.string().max(500).optional(),
  heroBookLabel: z.string().trim().min(1).max(50).optional(),
  heroChatLabel: z.string().trim().min(1).max(50).optional(),
  heroVideoUrl: ImageUrlSchema.optional(),
  hideHeroImage: z.boolean().optional(),
  introHeading: z.string().max(200).optional(),
  introText: z.string().max(1000).optional(),
  introImageUrl: ImageUrlSchema.optional(),
  introImageAlt: z.string().trim().max(255).optional(),
  introLinkLabel: z.string().trim().min(1).max(50).optional(),
  showBody: z.boolean().optional(),
  hiddenSections: z
    .array(z.enum(Object.keys(HOME_SECTION_LABELS) as HomeSection[]))
    .max(8)
    .optional(),
  roomsHeading: z.string().trim().min(1).max(200).optional(),
  roomsIntro: z.string().max(300).optional(),
  roomsLinkLabel: z.string().trim().min(1).max(50).optional(),
  amenitiesHeading: z.string().trim().min(1).max(200).optional(),
  amenitiesLinkLabel: z.string().trim().min(1).max(50).optional(),
  galleryHeading: z.string().trim().min(1).max(200).optional(),
  galleryLinkLabel: z.string().trim().min(1).max(50).optional(),
  reviewsHeading: z.string().trim().min(1).max(200).optional(),
  locationHeading: z.string().trim().min(1).max(200).optional(),
  ctaHeading: z.string().max(200).optional(),
  whyChooseUs: z.array(HomeWhyChooseUsItemSchema).max(4).optional().default([]),
  ctaText: z.string().max(300).optional(),
  ctaButtonLabel: z.string().max(50).optional(),
  ctaChatLabel: z.string().trim().min(1).max(50).optional(),
});

export type HomeStructuredContent = z.input<typeof HomeStructuredContentSchema>;

export const AboutValueCardSchema = z.object({
  icon: z.string().min(1).max(50),
  title: z.string().min(1).max(100),
  text: z.string().min(1).max(255),
});

export const AboutSupportingImageSchema = z.object({
  url: ImageUrlSchema.refine(
    (value) => !!value,
    ERROR_MESSAGES.IMAGE_IS_REQUIRED,
  ),
  alt: z.string().min(1).max(255),
});

export const AboutStructuredContentSchema = z.object({
  valueCards: z.array(AboutValueCardSchema).max(4).optional().default([]),
  supportingImages: z
    .array(AboutSupportingImageSchema)
    .max(2)
    .optional()
    .default([]),
  surroundingsText: z.string().max(1000).optional(),
});

const publicHeading = z.string().trim().max(200).optional();
const publicCopy = z.string().trim().max(1000).optional();
const publicLabel = z.string().trim().max(80).optional();

export const RoomsPageContentSchema = z.object({
  groupHeading: publicHeading,
  groupText: publicCopy,
  groupButtonLabel: publicLabel,
  policiesHeading: publicHeading,
  policiesLinkLabel: publicLabel,
});

export const EnquiryPageContentSchema = z.object({
  helpHeading: publicHeading,
  helpText: publicCopy,
  chatButtonLabel: publicLabel,
  roomsButtonLabel: publicLabel,
  contactLinkLabel: publicLabel,
});

export const SitePageUpdateSchema = z.object({
  title: z.string().min(1, ERROR_MESSAGES.TITLE_IS_REQUIRED).max(200),
  metaTitle: z
    .string()
    .max(160, ERROR_MESSAGES.META_TITLE_TOO_LONG)
    .nullable()
    .optional(),
  metaDescription: z
    .string()
    .max(320, ERROR_MESSAGES.META_DESCRIPTION_TOO_LONG)
    .nullable()
    .optional(),
  ogImageUrl: ImageUrlSchema.nullable().optional(),
  intro: z.string().max(1000).nullable().optional(),
  heroImageUrl: ImageUrlSchema.nullable().optional(),
  heroImageAlt: z.string().trim().max(255).nullable().optional(),
  status: z.enum(['draft', 'published']),
  bodyMarkdown: z
    .string()
    .max(50000, ERROR_MESSAGES.PAGE_BODY_CANNOT_EXCEED_50_000_CHARACTERS),
  structuredContent: z.record(z.string(), z.unknown()).optional().default({}),
  expectedVersion: z.iso.datetime(),
});

export const FacilitySchema = z
  .object({
    name: z.string().min(1, ERROR_MESSAGES.FACILITY_NAME_IS_REQUIRED).max(150),
    slug: z
      .string()
      .min(1)
      .max(150)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, ERROR_MESSAGES.SLUG_PATTERN_INVALID)
      .optional(),
    description: z
      .string()
      .max(1000, ERROR_MESSAGES.DESCRIPTION_CANNOT_EXCEED_1_000_CHARACTERS)
      .nullable()
      .optional(),
    openingHours: z
      .string()
      .max(255, ERROR_MESSAGES.OPENING_HOURS_CANNOT_EXCEED_255_CHARACTERS)
      .nullable()
      .optional(),
    pricing: z.enum(['free', 'paid', 'custom']).nullable().optional(),
    priceNote: z.string().max(255).nullable().optional(),
    capacity: z.string().max(100).nullable().optional(),
    ctaLabel: z.string().max(100).nullable().optional(),
    ctaTopic: z
      .enum([
        'none',
        'general',
        'group_booking',
        'event_conference',
        'corporate_account',
      ])
      .nullable()
      .optional(),
    imageUrl: ImageUrlSchema.nullable().optional(),
    imageAlt: z.string().max(255).nullable().optional(),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
    confirmSlugChange: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (
        data.isActive &&
        data.imageUrl &&
        (!data.imageAlt || data.imageAlt.trim() === '')
      ) {
        return false;
      }
      return true;
    },
    {
      message: ERROR_MESSAGES.FACILITY_ALT_REQUIRED,
      path: ['imageAlt'],
    },
  );

export const GalleryCategoryEnum = z.enum([
  'rooms',
  'facilities',
  'exterior',
  'dining',
  'events',
  'surroundings',
  'other',
]);

export const GalleryUpdateSchema = z
  .object({
    category: GalleryCategoryEnum,
    title: z.string().max(150).nullable().optional(),
    altText: z.string().max(255),
    caption: z.string().max(1000).nullable().optional(),
    roomTypeId: z.string().uuid().nullable().optional(),
    facilityId: z.string().uuid().nullable().optional(),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().optional(),
  })
  .refine(
    (data) => {
      if (data.isActive && (!data.altText || data.altText.trim() === '')) {
        return false;
      }
      return true;
    },
    {
      message: ERROR_MESSAGES.GALLERY_ALT_REQUIRED,
      path: ['altText'],
    },
  );

export const GalleryBulkSchema = z.object({
  ids: z
    .array(z.string().uuid())
    .min(1, ERROR_MESSAGES.SELECT_AT_LEAST_ONE_PHOTO),
  action: z.enum([
    'categorize',
    'set_room_type',
    'set_facility',
    'publish',
    'unpublish',
    'delete',
  ]),
  category: GalleryCategoryEnum.optional(),
  roomTypeId: z.string().uuid().nullable().optional(),
  facilityId: z.string().uuid().nullable().optional(),
});

export const TestimonialSchema = z
  .object({
    guestName: z
      .string()
      .min(1, ERROR_MESSAGES.GUEST_NAME_IS_REQUIRED)
      .max(150),
    roomTypeId: z.string().uuid().nullable().optional(),
    location: z.string().max(100).nullable().optional(),
    quote: z
      .string()
      .min(1, ERROR_MESSAGES.QUOTE_IS_REQUIRED)
      .max(600, ERROR_MESSAGES.QUOTE_CANNOT_EXCEED_600_CHARACTERS),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    stayType: z.string().max(50).nullable().optional(),
    isFeatured: z.boolean().default(false),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
    imageUrl: ImageUrlSchema.nullable().optional(),
    imageAlt: z.string().max(255).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.imageUrl && (!data.imageAlt || data.imageAlt.trim() === '')) {
        return false;
      }
      return true;
    },
    {
      message: ERROR_MESSAGES.GUEST_PHOTO_ALT_REQUIRED,
      path: ['imageAlt'],
    },
  );

export const FaqSchema = z.object({
  question: z.string().min(1, ERROR_MESSAGES.QUESTION_IS_REQUIRED).max(255),
  answer: z
    .string()
    .trim()
    .min(1, ERROR_MESSAGES.ANSWER_IS_REQUIRED)
    .max(5000)
    .refine(
      (value) => validateMarkdownSecurity(value).valid,
      ERROR_MESSAGES.ANSWER_CONTAINS_UNSUPPORTED_OR_UNSAFE_MARKUP,
    ),
  category: z.string().max(50).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const TeamMemberSchema = z
  .object({
    name: z.string().min(1, ERROR_MESSAGES.NAME_IS_REQUIRED).max(150),
    role: z.string().max(100).nullable().optional(),
    bio: z
      .string()
      .max(500, ERROR_MESSAGES.BIO_CANNOT_EXCEED_500_CHARACTERS)
      .nullable()
      .optional(),
    imageUrl: ImageUrlSchema.nullable().optional(),
    imageAlt: z.string().max(255).nullable().optional(),
    email: z.string().email().nullable().optional().or(z.literal('')),
    phone: z.string().max(30).nullable().optional(),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  })
  .refine(
    (data) => {
      if (data.imageUrl && (!data.imageAlt || data.imageAlt.trim() === '')) {
        return false;
      }
      return true;
    },
    {
      message: ERROR_MESSAGES.PHOTO_ALT_REQUIRED,
      path: ['imageAlt'],
    },
  );

export const NearbyAttractionSchema = z.object({
  name: z.string().min(1, ERROR_MESSAGES.NAME_IS_REQUIRED).max(150),
  distance: z.string().max(50).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  imageUrl: ImageUrlSchema.nullable().optional(),
  imageAlt: z.string().max(255).nullable().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const ReorderSchema = z.object({
  ids: z
    .array(z.string().uuid())
    .min(1, ERROR_MESSAGES.AT_LEAST_ONE_ITEM_IS_REQUIRED_TO_REORDER)
    .max(1000)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      ERROR_MESSAGES.DUPLICATE_IDS_ARE_NOT_ALLOWED,
    ),
});

// Form controls use empty strings for optional fields; API payloads retain nulls.
export const AttractionFormSchema = z
  .object({
    ...NearbyAttractionSchema.shape,
    distance: z.string().transform((value) => value || null),
    description: z.string().transform((value) => value || null),
    imageUrl: z.string().transform((value) => value || null),
    imageAlt: z.string().transform((value) => value || null),
  })
  .transform((value): z.input<typeof NearbyAttractionSchema> => value)
  .pipe(NearbyAttractionSchema);
export const TeamFormSchema = z
  .object({
    ...TeamMemberSchema.shape,
    role: z.string().transform((value) => value || null),
    bio: z.string().transform((value) => value || null),
    email: z.string().transform((value) => value || null),
    phone: z.string().transform((value) => value || null),
    imageUrl: z.string().transform((value) => value || null),
    imageAlt: z.string().transform((value) => value || null),
  })
  .transform((value): z.input<typeof TeamMemberSchema> => value)
  .pipe(TeamMemberSchema);
export const FacilityFormSchema = z
  .object({
    ...FacilitySchema.shape,
    description: z.string().transform((value) => value || null),
    openingHours: z.string().transform((value) => value || null),
    priceNote: z.string().transform((value) => value || null),
    capacity: z.string().transform((value) => value || null),
    ctaLabel: z.string().transform((value) => value || null),
    imageUrl: z.string().transform((value) => value || null),
    imageAlt: z.string().transform((value) => value || null),
    slug: z.string().transform((value) => value || undefined),
    ctaTopic: z
      .enum([
        'none',
        'general',
        'group_booking',
        'event_conference',
        'corporate_account',
      ])
      .transform((value) => (value === 'none' ? null : value)),
  })
  .transform((value) => ({
    ...value,
    priceNote: value.pricing === 'free' ? null : value.priceNote,
  }))
  .transform((value): z.input<typeof FacilitySchema> => value)
  .pipe(FacilitySchema);
export const TestimonialFormSchema = z
  .object({
    ...TestimonialSchema.shape,
    stayType: z.string().transform((value) => value || null),
    location: z.string().transform((value) => value || null),
    roomTypeId: z.string().transform((value) => value || null),
    imageUrl: z.string().transform((value) => value || null),
    imageAlt: z.string().transform((value) => value || null),
  })
  .transform((value): z.input<typeof TestimonialSchema> => value)
  .pipe(TestimonialSchema);

export const PageEditorFormSchema = SitePageUpdateSchema.omit({
  expectedVersion: true,
})
  .extend({
    structured: z.looseObject({
      ...HomeStructuredContentSchema.shape,
      ...AboutStructuredContentSchema.shape,
      ...RoomsPageContentSchema.shape,
      ...EnquiryPageContentSchema.shape,
      whyChooseUs:
        HomeStructuredContentSchema.shape.whyChooseUs.removeDefault(),
      valueCards: AboutStructuredContentSchema.shape.valueCards.removeDefault(),
      supportingImages:
        AboutStructuredContentSchema.shape.supportingImages.removeDefault(),
    }),
  })
  .omit({ structuredContent: true });
export const GalleryUploadFormSchema = z.object({
  selectedCategory: GalleryCategoryEnum,
  selectedRoomType: z.union([z.uuid(), z.literal('')]),
  selectedFacility: z.union([z.uuid(), z.literal('')]),
});
