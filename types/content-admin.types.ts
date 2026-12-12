import type { z } from 'zod';

import type {
  AttractionFormSchema,
  FacilityFormSchema,
  TeamFormSchema,
  TestimonialFormSchema,
} from '@/schemas/content-admin.schema';
import type { RichBlock } from '@/types/content.types';

export type FixedSitePageSlug =
  | 'home'
  | 'about'
  | 'terms'
  | 'privacy'
  | 'cancellation-policy'
  | 'house-rules';

export const MAX_FEATURED_TESTIMONIALS = 6;
export const MAX_GALLERY_BATCH_SIZE = 20;
export const MAX_GALLERY_IMAGES = 200;

export interface ContentHubAreaSummary {
  published: number;
  draft: number;
  total: number;
  lastUpdatedAt: string | null;
}

export interface ContentHubSummary {
  pages: ContentHubAreaSummary;
  facilities: ContentHubAreaSummary;
  gallery: ContentHubAreaSummary;
  testimonials: ContentHubAreaSummary;
  faqs: ContentHubAreaSummary;
  team: ContentHubAreaSummary;
  attractions: ContentHubAreaSummary;
}

export interface HomeWhyChooseUsItem {
  icon: string;
  title: string;
  text: string;
}

export interface HomeStructuredContent {
  heroVideoUrl?: string;
  introHeading?: string;
  introText?: string;
  introImageUrl?: string;
  introImageAlt?: string;
  ctaHeading?: string;
  whyChooseUs?: HomeWhyChooseUsItem[];
  ctaText?: string;
  ctaButtonLabel?: string;
}

export interface AboutValueCard {
  icon: string;
  title: string;
  text: string;
}

export interface AboutSupportingImage {
  url: string;
  alt: string;
}

export interface AboutStructuredContent {
  valueCards?: AboutValueCard[];
  supportingImages?: AboutSupportingImage[];
  surroundingsText?: string;
}

export type StructuredPageContent =
  | { type: 'home'; data: HomeStructuredContent }
  | { type: 'about'; data: AboutStructuredContent }
  | { type: 'legal'; data: Record<string, never> };

export interface SitePageListItem {
  id: string;
  slug: string;
  title: string;
  status: 'draft' | 'published';
  updatedAt: string;
  editorName: string | null;
}

export interface PolicyContextSettings {
  cancellationPolicyType?: string | null;
  freeCancellationHours?: number | null;
  refundPercentAfterWindow?: number | null;
  noShowPolicy?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  smokingPolicy?: string | null;
  petsAllowed?: boolean | null;
  idRequiredAtCheckin?: boolean | null;
}

export interface SitePageDetail {
  id: string;
  slug: string;
  title: string;
  status: 'draft' | 'published';
  metaTitle: string | null;
  metaDescription: string | null;
  intro: string | null;
  ogImageUrl: string | null;
  heroImageUrl: string | null;
  heroImageAlt: string | null;
  bodyMarkdown: string;
  parsedBlocks: RichBlock[];
  structuredContent: Record<string, unknown>;
  updatedAt: string;
  policyContext?: PolicyContextSettings;
}

export interface SitePageRevisionItem {
  id: string;
  pageId: string;
  title: string | null;
  body: string | null;
  content: Record<string, unknown> | null;
  editedBy: string | null;
  editorName: string | null;
  note: string | null;
  createdAt: string;
}

export interface FacilityAdminItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  kind: string;
  openingHours: string | null;
  pricing: 'free' | 'paid' | 'custom' | null;
  priceNote: string | null;
  capacity: string | null;
  ctaLabel: string | null;
  ctaTopic: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  isActive: boolean;
  sortOrder: number;
  linkedGalleryCount: number;
  updatedAt: string;
}

export interface GalleryAdminItem {
  id: string;
  category: string;
  title: string | null;
  altText: string;
  imageUrl: string;
  thumbnailUrl: string | null;
  caption: string | null;
  roomTypeId: string | null;
  roomTypeName?: string | null;
  facilityId: string | null;
  facilityName?: string | null;
  width: number | null;
  height: number | null;
  blurDataUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  isOgImage?: boolean;
  isRoomCover?: boolean;
  updatedAt: string;
}

export interface TestimonialAdminItem {
  id: string;
  guestName: string;
  roomTypeId: string | null;
  roomTypeName?: string | null;
  location: string | null;
  quote: string;
  rating: number | null;
  stayType: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  imageUrl: string | null;
  imageAlt: string | null;
  updatedAt: string;
}

export interface FaqAdminItem {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface TeamMemberAdminItem {
  id: string;
  name: string;
  role: string | null;
  bio: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface NearbyAttractionAdminItem {
  id: string;
  name: string;
  distance: string | null;
  description: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  sortOrder: number;
  isActive: boolean;
  updatedAt: string;
}

export interface GalleryAdminResponse {
  items: GalleryAdminItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: { overallTotal: number; maxImages: number; limitReached: boolean };
}

export interface LinkedGalleryItem {
  id: string;
  title: string | null;
  altText: string;
  imageUrl: string;
}

export interface FacilityDeleteDependencyResult {
  canDelete: boolean;
  linkedImageCount: number;
  linkedImages: LinkedGalleryItem[];
  blockingMessage?: string;
}

export interface GalleryDeleteDependencyResult {
  canDelete: boolean;
  blockingReasons: string[];
}

export interface PageUnpublishDependencyResult {
  canUnpublish: boolean;
  reason?: string;
}

export interface MarkdownValidationResult {
  valid: boolean;
  errors: string[];
  blocks: RichBlock[];
  sanitizedMarkdown: string;
}

export type AttractionFormInput = z.input<typeof AttractionFormSchema>;
export type AttractionFormOutput = z.output<typeof AttractionFormSchema>;
export type TeamFormInput = z.input<typeof TeamFormSchema>;
export type TeamFormOutput = z.output<typeof TeamFormSchema>;
export type FacilityFormInput = z.input<typeof FacilityFormSchema>;
export type FacilityFormOutput = z.output<typeof FacilityFormSchema>;
export type TestimonialFormInput = z.input<typeof TestimonialFormSchema>;
export type TestimonialFormOutput = z.output<typeof TestimonialFormSchema>;
