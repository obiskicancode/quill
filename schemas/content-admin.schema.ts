import { z } from 'zod';

import { validateMarkdownSecurity } from '@/lib/content/markdown-sanitizer';
import { ImageUrlSchema } from '@/schemas/image.schema';

export const HomeWhyChooseUsItemSchema = z.object({
  icon: z.string().min(1).max(50),
  title: z.string().min(1).max(100),
  text: z.string().min(1).max(255),
});

export const HomeStructuredContentSchema = z.object({
  introHeading: z.string().max(200).optional(),
  introText: z.string().max(1000).optional(),
  whyChooseUs: z.array(HomeWhyChooseUsItemSchema).max(4).optional().default([]),
  ctaText: z.string().max(300).optional(),
  ctaButtonLabel: z.string().max(50).optional(),
});

export const AboutValueCardSchema = z.object({
  icon: z.string().min(1).max(50),
  title: z.string().min(1).max(100),
  text: z.string().min(1).max(255),
});

export const AboutSupportingImageSchema = z.object({
  url: ImageUrlSchema.refine((value) => !!value, 'Image is required'),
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

export const SitePageUpdateSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  metaTitle: z
    .string()
    .max(160, 'Meta title must be under 160 characters')
    .nullable()
    .optional(),
  metaDescription: z
    .string()
    .max(320, 'Meta description must be under 320 characters')
    .nullable()
    .optional(),
  ogImageUrl: ImageUrlSchema.nullable().optional(),
  status: z.enum(['draft', 'published']),
  bodyMarkdown: z
    .string()
    .max(50000, 'Page body cannot exceed 50,000 characters'),
  structuredContent: z.record(z.string(), z.unknown()).optional().default({}),
  expectedVersion: z.iso.datetime(),
});

export const FacilitySchema = z
  .object({
    name: z.string().min(1, 'Facility name is required').max(150),
    slug: z
      .string()
      .min(1)
      .max(150)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Slug must be lowercase alphanumeric with hyphens',
      )
      .optional(),
    description: z
      .string()
      .max(1000, 'Description cannot exceed 1,000 characters')
      .nullable()
      .optional(),
    openingHours: z
      .string()
      .max(255, 'Opening hours cannot exceed 255 characters')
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
      message:
        'Alt text is required before publishing a facility with an image',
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
      message: 'Alt text is required before publishing a gallery photo',
      path: ['altText'],
    },
  );

export const GalleryBulkSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, 'Select at least one photo'),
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
    guestName: z.string().min(1, 'Guest name is required').max(150),
    roomTypeId: z.string().uuid().nullable().optional(),
    location: z.string().max(100).nullable().optional(),
    quote: z
      .string()
      .min(1, 'Quote is required')
      .max(600, 'Quote cannot exceed 600 characters'),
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
      message: 'Alt text is required when a guest photo is provided',
      path: ['imageAlt'],
    },
  );

export const FaqSchema = z.object({
  question: z.string().min(1, 'Question is required').max(255),
  answer: z
    .string()
    .trim()
    .min(1, 'Answer is required')
    .max(5000)
    .refine(
      (value) => validateMarkdownSecurity(value).valid,
      'Answer contains unsupported or unsafe markup.',
    ),
  category: z.string().max(50).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const TeamMemberSchema = z
  .object({
    name: z.string().min(1, 'Name is required').max(150),
    role: z.string().max(100).nullable().optional(),
    bio: z
      .string()
      .max(500, 'Bio cannot exceed 500 characters')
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
      message: 'Alt text is required when a photo is provided',
      path: ['imageAlt'],
    },
  );

export const NearbyAttractionSchema = z.object({
  name: z.string().min(1, 'Name is required').max(150),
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
    .min(1, 'At least one item is required to reorder')
    .max(1000)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      'Duplicate IDs are not allowed',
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
