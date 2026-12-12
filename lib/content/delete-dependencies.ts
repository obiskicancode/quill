import { ERROR_MESSAGES } from '@/constants/error-messages';
import type {
  FacilityDeleteDependencyResult,
  GalleryDeleteDependencyResult,
  PageUnpublishDependencyResult,
} from '@/types/content-admin.types';

export type {
  LinkedGalleryItem,
  FacilityDeleteDependencyResult,
  GalleryDeleteDependencyResult,
  PageUnpublishDependencyResult,
} from '@/types/content-admin.types';

/**
 * Checks if a facility has gallery images associated with it.
 * Deleting is blocked unless detached first.
 */
export async function checkFacilityDeleteDependencies(
  facilityId: string,
): Promise<FacilityDeleteDependencyResult> {
  const { db } = await import('@/db');
  const { galleryImages } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');

  const images = await db
    .select({
      id: galleryImages.id,
      title: galleryImages.title,
      altText: galleryImages.altText,
      imageUrl: galleryImages.imageUrl,
    })
    .from(galleryImages)
    .where(eq(galleryImages.facilityId, facilityId));

  if (images.length > 0) {
    return {
      canDelete: false,
      linkedImageCount: images.length,
      linkedImages: images,
      blockingMessage: `This facility is referenced by ${images.length} gallery photo(s). Detach these photos first or confirm removing the facility association before deleting.`,
    };
  }

  return {
    canDelete: true,
    linkedImageCount: 0,
    linkedImages: [],
  };
}

/**
 * Checks if a gallery image is actively used as an Open Graph image on any site page
 * or as the cover photo for a room type.
 */
export async function checkGalleryImageDeleteDependencies(
  imageId: string,
): Promise<GalleryDeleteDependencyResult> {
  const { db } = await import('@/db');
  const {
    galleryImages,
    roomTypes,
    sitePages,
    facilities,
    teamMembers,
    testimonials,
    hotelSettings,
  } = await import('@/db/schema');
  const { and, eq, or, sql } = await import('drizzle-orm');

  const [image] = await db
    .select()
    .from(galleryImages)
    .where(eq(galleryImages.id, imageId))
    .limit(1);

  if (!image) {
    return { canDelete: true, blockingReasons: [] };
  }

  const blockingReasons: string[] = [];

  const pagesWithOg = await db
    .select({ slug: sitePages.slug, title: sitePages.title })
    .from(sitePages)
    .where(eq(sitePages.ogImageUrl, image.imageUrl));

  if (pagesWithOg.length > 0) {
    const pageTitles = pagesWithOg.map((p) => p.title).join(', ');
    blockingReasons.push(
      ERROR_MESSAGES.PHOTO_USED_BY_PAGE_PREVIEWS(pageTitles),
    );
  }

  const roomsWithCover = await db
    .select({ id: roomTypes.id, name: roomTypes.name })
    .from(roomTypes)
    .where(
      and(
        eq(roomTypes.coverImageUrl, image.imageUrl),
        eq(roomTypes.isActive, true),
      ),
    );

  if (roomsWithCover.length > 0) {
    const roomNames = roomsWithCover.map((r) => r.name).join(', ');
    blockingReasons.push(ERROR_MESSAGES.PHOTO_USED_BY_ROOM_TYPES(roomNames));
  }

  const references = await Promise.all([
    db
      .select({ id: facilities.id })
      .from(facilities)
      .where(eq(facilities.imageUrl, image.imageUrl)),
    db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(eq(teamMembers.imageUrl, image.imageUrl)),
    db
      .select({ id: testimonials.id })
      .from(testimonials)
      .where(eq(testimonials.imageUrl, image.imageUrl)),
    db
      .select({ id: hotelSettings.id })
      .from(hotelSettings)
      .where(
        or(
          eq(hotelSettings.heroImageUrl, image.imageUrl),
          eq(hotelSettings.logoUrl, image.imageUrl),
          eq(hotelSettings.faviconUrl, image.imageUrl),
          eq(hotelSettings.defaultOgImageUrl, image.imageUrl),
        ),
      ),
    db
      .select({ id: sitePages.id })
      .from(sitePages)
      .where(
        or(
          eq(sitePages.heroImageUrl, image.imageUrl),
          sql`${sitePages.content}->'structured'->>'introImageUrl' = ${image.imageUrl}`,
          sql`${sitePages.content}->'structured'->'supportingImages' @> ${JSON.stringify([{ url: image.imageUrl }])}::jsonb`,
        ),
      ),
  ]);
  if (references.some((rows) => rows.length > 0))
    blockingReasons.push(
      ERROR_MESSAGES.THIS_IMAGE_IS_USED_BY_SITE_CONTENT_OR_BRANDING_CHOOSE_A_REPLACEMENT_BEFORE_DELETING_IT,
    );

  return {
    canDelete: blockingReasons.length === 0,
    blockingReasons,
  };
}

/**
 * Checks if a site page is allowed to be unpublished.
 * Home can never be unpublished; checkout/contact/footer legal pages cannot be unpublished.
 */
export function checkPageUnpublishDependencies(
  slug: string,
): PageUnpublishDependencyResult {
  if (slug === 'home') {
    return {
      canUnpublish: false,
      reason:
        ERROR_MESSAGES.THE_HOME_PAGE_CANNOT_BE_UNPUBLISHED_BECAUSE_IT_SERVES_AS_THE_ROOT_OF_THE_HOTEL_WEBSITE,
    };
  }

  const protectedLegalSlugs = [
    'terms',
    'privacy',
    'cancellation-policy',
    'house-rules',
  ];

  if (protectedLegalSlugs.includes(slug)) {
    return {
      canUnpublish: false,
      reason:
        ERROR_MESSAGES.UNPUBLISHING_THIS_LEGAL_PAGE_IS_BLOCKED_BECAUSE_THE_PUBLIC_CHECKOUT_FLOW_CONTACT_FORM_AND_FOOTER_REQUIRE_IT,
    };
  }

  return { canUnpublish: true };
}
