import { cache } from 'react';

import { config } from '@/config';
import { POLICY_SLUGS } from '@/constants/content';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  getAmenityRows,
  getGalleryRows,
  getHotelRow,
  getRoomTypesWithDetails,
  getSocialLinkRows,
  getTestimonialRows,
} from '@/lib/db/queries/content-data';
import {
  listFacilities,
  listFaqs,
  listNearbyAttractions,
  listSitePages,
  listTeamMembers,
} from '@/lib/db/repositories/content.repo';
import { listExtras } from '@/lib/db/repositories/extras.repo';
import { featuredRoomCards } from '@/lib/rooms/catalog';
import { getAnalyticsTrackers } from '@/lib/settings/analytics';
import { HomeStructuredContentSchema } from '@/schemas/content-admin.schema';
import type { ExtraItem } from '@/types/checkout.types';
import type {
  AnalyticsSettings,
  ConsentSettings,
  Facility,
  Faq,
  GalleryImageRecord,
  HotelContentSettings,
  NearbyAttraction,
  PolicyPage,
  PolicySettings,
  PolicySlug,
  SitePage,
  SocialLink,
  TeamMember,
} from '@/types/content.types';
import type {
  AmenityKey,
  Room,
  SiteConfig,
  Testimonial,
} from '@/types/site.types';

import {
  mapAttraction,
  mapExtra,
  mapFacility,
  mapFaq,
  mapGalleryImage,
  mapHotelSettings,
  mapPolicyPage,
  mapPolicySettings,
  mapPublicSite,
  mapSitePage,
  mapTeamMember,
  mapTestimonial,
} from '../db/mappers/content.mapper';

/**
 * Read-side content API for public pages and metadata. React `cache` wraps the
 * expensive lookups so repeated calls in one request share the same DB reads.
 * Missing hotel settings throw rather than yielding blank content; optional
 * collections are filtered and ordered by their mappers below.
 */

const hotel = cache(async () => (await getHotelRow()) ?? null);
const social = cache(() => getSocialLinkRows());
const roomTypes = cache(() => getRoomTypesWithDetails());
const allRooms = cache(async () => (await roomTypes()).map((r) => r.room));
const sitePages = cache(() => listSitePages());

async function requireHotel() {
  const row = await hotel();
  if (!row) throw new Error(ERROR_MESSAGES.HOTEL_SETTINGS_MISSING);
  return row;
}

export const getHotelSettings = cache(
  async (): Promise<HotelContentSettings> => {
    const row = await requireHotel();
    const links = await social();
    return mapHotelSettings(row, links, (await roomTypes()).length);
  },
);

/** Public site config derived from hotel settings, social links and the site URL. */
export const getPublicSite = cache(async (): Promise<SiteConfig> => {
  const [row, links, rooms] = await Promise.all([
    requireHotel(),
    social(),
    roomTypes(),
  ]);
  const site = mapPublicSite(row, links, rooms.length, config.SITE.URL);
  const home = await getPublishedSitePage('home');
  const structured = HomeStructuredContentSchema.safeParse(home?.content);
  if (structured.data?.hideHeroImage) {
    site.hero.image = { src: '', alt: '' };
  } else if (home?.heroImage.src) {
    site.hero.image = home.heroImage;
  }
  if (home && structured.success) {
    const content = structured.data;
    site.hero.headline =
      content.heroHeading ?? (site.hero.headline || home.title);
    site.hero.subheadline =
      content.heroText ?? (site.hero.subheadline || home.intro);
    if (content.heroVideoUrl !== undefined) {
      site.hero.video = content.heroVideoUrl
        ? {
            src: content.heroVideoUrl,
            type: /\.webm(?:[?#]|$)/i.test(content.heroVideoUrl)
              ? 'video/webm'
              : 'video/mp4',
          }
        : null;
    }
    site.intro = {
      ...site.intro,
      ...(content.introHeading !== undefined
        ? { heading: content.introHeading }
        : {}),
      ...(content.introText !== undefined
        ? { body: content.introText.split(/\n\s*\n/).filter(Boolean) }
        : {}),
    };
    if (content.introImageUrl !== undefined) {
      site.intro.image = {
        src: content.introImageUrl,
        alt: content.introImageAlt ?? '',
      };
    }
    site.cta = {
      ...site.cta,
      ...(content.ctaHeading !== undefined
        ? { heading: content.ctaHeading }
        : {}),
      ...(content.ctaText !== undefined ? { text: content.ctaText } : {}),
      ...(content.ctaButtonLabel !== undefined
        ? { buttonLabel: content.ctaButtonLabel }
        : {}),
    };
  }
  return site;
});

/**
 * Consent banner settings. Analytics is enabled only when a provider other than
 * `none` has a measurement ID configured. Retention and the privacy link are
 * fixed policy values rather than DB-driven.
 */
export const getConsentSettings = cache(async (): Promise<ConsentSettings> => {
  const row = await requireHotel();
  const analytics = (row.analytics ?? {}) as AnalyticsSettings;
  return {
    enabled: Object.values(getAnalyticsTrackers(analytics)).some(Boolean),
    privacyPolicyHref: '/policies/privacy',
    retentionDays: 180,
  };
});

/** Loads a published page by slug; returns null when the page is absent or unpublished. */
export async function getPublishedSitePage(
  slug: SitePage['slug'],
): Promise<SitePage | null> {
  const rows = await sitePages();
  const row = rows.find((p) => p.slug === slug && p.status === 'published');
  return row ? mapSitePage(row) : null;
}

/** Loads a published page by slug; throws when the page is absent or unpublished. */
export async function getSitePage(slug: SitePage['slug']): Promise<SitePage> {
  const page = await getPublishedSitePage(slug);
  if (!page) throw new Error(ERROR_MESSAGES.PAGE_NOT_PUBLISHED(slug));
  return page;
}

/** Published about page, or null when it is absent or unpublished. */
export const getAboutPage = async () => getPublishedSitePage('about');

/** First four value cards from the about page; empty when it is unpublished. */
export const getValueCards = async () => {
  const page = await getPublishedSitePage('about');
  return page?.content.valueCards.slice(0, 4) ?? [];
};

export const getHighlights = async () => {
  const s = await getHotelSettings();
  return { year: s.yearEstablished, rooms: s.roomCount };
};

/** Published team members only, sorted by explicit display order. */
export const getTeam = async (): Promise<TeamMember[]> => {
  const rows = await listTeamMembers();
  return rows
    .map(mapTeamMember)
    .filter((m) => m.isPublished)
    .sort((a, b) => a.sortOrder - b.sortOrder);
};

export const getAttractions = async (): Promise<NearbyAttraction[]> => {
  const rows = await listNearbyAttractions();
  return rows.map(mapAttraction).sort((a, b) => a.sortOrder - b.sortOrder);
};

/** Featured testimonials only, ordered alphabetically by guest name. */
export const getPublishedTestimonials = async (): Promise<Testimonial[]> => {
  const rows = await getTestimonialRows();
  return rows
    .filter((row) => row.isFeatured)
    .map(mapTestimonial)
    .sort((a, b) => (a.guestName > b.guestName ? 1 : -1));
};

export const getFacilities = async (): Promise<Facility[]> => {
  const rows = await listFacilities();
  return rows.map(mapFacility).sort((a, b) => a.sortOrder - b.sortOrder);
};

/**
 * Amenities present in at least half of all rooms, ordered by how many rooms
 * include them. Falls back to the raw key when no label row exists.
 */
export const getRoomAmenities = async (): Promise<
  { key: AmenityKey; label: string }[]
> => {
  const rooms = await allRooms();
  const amenityRows = await getAmenityRows();
  const labels = new Map(amenityRows.map((a) => [a.key, a.label]));
  const counts = new Map<string, number>();
  for (const room of rooms)
    for (const amenity of room.amenities)
      counts.set(amenity, (counts.get(amenity) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => rooms.length > 0 && n >= rooms.length / 2)
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => ({
      key: key as AmenityKey,
      label: labels.get(key) ?? key,
    }));
};

/** Checkout extras sorted alphabetically by name. */
export const getExtras = async (): Promise<ExtraItem[]> => {
  const rows = await listExtras();
  return rows.map(mapExtra).sort((a, b) => a.name.localeCompare(b.name));
};

/** Active gallery images only, sorted by explicit display order. */
export const getGalleryImages = async (): Promise<GalleryImageRecord[]> => {
  const rows = await getGalleryRows();
  return rows
    .filter((row) => row.isActive)
    .map(mapGalleryImage)
    .sort((a, b) => a.sortOrder - b.sortOrder);
};

export const getRoomTypeOptions = async () => {
  const rooms = await allRooms();
  return rooms.map((r) => ({ id: r.id, name: r.name }));
};

export const getFaqs = async (): Promise<Faq[]> => {
  const rows = await listFaqs();
  return rows.map(mapFaq).sort((a, b) => a.sortOrder - b.sortOrder);
};

export const getSocialLinks = async (): Promise<SocialLink[]> =>
  (await getHotelSettings()).socialLinks;

/** Facilities usable for events, excluding the catch-all `other` kind. */
export const getEventFacilities = async (): Promise<Facility[]> =>
  (await getFacilities()).filter((x) => x.kind !== 'other');

/** Up to three attractions reduced to name and distance copy for teasers. */
export const getLandmarks = async () => {
  const attractions = await getAttractions();
  return attractions
    .slice(0, 3)
    .map((a) => ({ name: a.name, distance: a.distanceNote }));
};

export const getFormSettings = async () => {
  const settings = await getHotelSettings();
  return { responseHours: settings.enquiryResponseHours };
};

/**
 * Published policy pages, restricted to the known `POLICY_SLUGS` and ordered by
 * that list rather than by arbitrary DB order.
 */
export const getPolicyPages = async (): Promise<PolicyPage[]> => {
  const rows = await sitePages();
  const data = POLICY_SLUGS.map((slug) =>
    rows.find((row) => row.slug === slug && row.template === 'policy'),
  )
    .map((row) => (row ? mapPolicyPage(row) : null))
    .filter((page): page is PolicyPage => Boolean(page))
    .filter((page) => page.isPublished)
    .sort(
      (a, b) => POLICY_SLUGS.indexOf(a.slug) - POLICY_SLUGS.indexOf(b.slug),
    );
  return data;
};

/** Returns the published policy or `null` (unlike `getSitePage`, which throws). */
export const getPolicyPage = async (
  slug: PolicySlug,
): Promise<PolicyPage | null> => {
  const pages = await getPolicyPages();
  return pages.find((p) => p.slug === slug) ?? null;
};

export type PolicyPageState =
  | { status: 'published'; page: PolicyPage }
  | { status: 'unpublished' }
  | { status: 'missing' };

/** Distinguishes a draft policy from one that has never been seeded. */
export const getPolicyPageState = async (
  slug: PolicySlug,
): Promise<PolicyPageState> => {
  const rows = await sitePages();
  const row = rows.find((p) => p.slug === slug && p.template === 'policy');
  if (!row) return { status: 'missing' };
  const page = mapPolicyPage(row);
  if (!page || !page.isPublished) return { status: 'unpublished' };
  return { status: 'published', page };
};

/** Policy-related settings derived from the hotel row. */
export const getPolicySettings = cache(async (): Promise<PolicySettings> => {
  const row = await requireHotel();
  return mapPolicySettings(row);
});

/**
 * Show up to three public room types, with featured types first.
 */
export const getFeaturedRooms = async (): Promise<Room[]> =>
  featuredRoomCards(await allRooms());

/** First six room amenities, for compact homepage strips. */
export const getFeaturedAmenities = async (): Promise<
  { key: AmenityKey; label: string }[]
> => (await getRoomAmenities()).slice(0, 6);

/** First six active gallery images, for homepage previews. */
export const getGalleryPreview = async (): Promise<GalleryImageRecord[]> =>
  (await getGalleryImages()).slice(0, 6);

/** First six featured testimonials, for homepage previews. */
export const getHomeTestimonials = async (): Promise<Testimonial[]> =>
  (await getPublishedTestimonials()).slice(0, 6);
