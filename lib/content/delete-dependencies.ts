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
  const { and, eq } = await import('drizzle-orm');

  const [image] = await db
    .select()
    .from(galleryImages)
    .where(eq(galleryImages.id, imageId))
    .limit(1);

  if (!image) {
    return { canDelete: true, blockingReasons: [] };
  }

  const blockingReasons: string[] = [];

  // Check site pages OG image
  const pagesWithOg = await db
    .select({ slug: sitePages.slug, title: sitePages.title })
    .from(sitePages)
    .where(eq(sitePages.ogImageUrl, image.imageUrl));

  if (pagesWithOg.length > 0) {
    const pageTitles = pagesWithOg.map((p) => p.title).join(', ');
    blockingReasons.push(
      `This photo is configured as the Open Graph share preview image for page(s): ${pageTitles}. Select a replacement image on those pages first.`,
    );
  }

  // Check room types cover image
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
    blockingReasons.push(
      `This photo is currently set as the primary cover photo for active room type(s): ${roomNames}. Change their cover photo before deleting.`,
    );
  }

  const [{ eq: equals, or }, { db: database }] = await Promise.all([
    import('drizzle-orm'),
    import('@/db'),
  ]);
  const references = await Promise.all([
    database
      .select({ id: facilities.id })
      .from(facilities)
      .where(equals(facilities.imageUrl, image.imageUrl)),
    database
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(equals(teamMembers.imageUrl, image.imageUrl)),
    database
      .select({ id: testimonials.id })
      .from(testimonials)
      .where(equals(testimonials.imageUrl, image.imageUrl)),
    database
      .select({ id: hotelSettings.id })
      .from(hotelSettings)
      .where(
        or(
          equals(hotelSettings.heroImageUrl, image.imageUrl),
          equals(hotelSettings.logoUrl, image.imageUrl),
          equals(hotelSettings.faviconUrl, image.imageUrl),
          equals(hotelSettings.defaultOgImageUrl, image.imageUrl),
        ),
      ),
    database
      .select({ id: sitePages.id })
      .from(sitePages)
      .where(equals(sitePages.heroImageUrl, image.imageUrl)),
  ]);
  if (references.some((rows) => rows.length > 0))
    blockingReasons.push(
      'This image is used by site content or branding. Choose a replacement before deleting it.',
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
        'The home page cannot be unpublished because it serves as the root of the hotel website.',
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
        'Unpublishing this legal page is blocked because the public checkout flow, contact form, and footer require it for compliance.',
    };
  }

  return { canUnpublish: true };
}
