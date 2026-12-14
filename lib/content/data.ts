import { cache } from 'react';

import { config } from '@/config';
import { POLICY_SLUGS } from '@/constants/content';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  countActiveRoomTypes,
  getCommonRoomAmenityRows,
  getGalleryRows,
  getHotelRow,
  getPublicRooms,
  getSocialLinkRows,
  getTestimonialRows,
} from '@/lib/db/queries/content-data';
import {
  getSitePageBySlug,
  listFacilities,
  listFaqs,
  listNearbyAttractions,
  listPublishedPolicyPages,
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
const sitePage = cache(getSitePageBySlug);

async function requireHotel() {
  const row = await hotel();
  if (!row) throw new Error(ERROR_MESSAGES.HOTEL_SETTINGS_MISSING);
  return row;
}

export const getHotelSettings = cache(
  async (): Promise<HotelContentSettings> => {
    const [row, links] = await Promise.all([requireHotel(), social()]);
    return mapHotelSettings(row, links);
  },
);

export const getPublicSite = cache(async (): Promise<SiteConfig> => {
  const [row, settings, home] = await Promise.all([
    requireHotel(),
    getHotelSettings(),
    getPublishedSitePage('home'),
  ]);
  const site = mapPublicSite(row, settings, config.SITE.URL);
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

export const getPublishedSitePage = cache(
  async (slug: SitePage['slug']): Promise<SitePage | null> => {
    const row = await sitePage(slug);
    return row?.status === 'published' ? mapSitePage(row) : null;
  },
);

/** Published about page, or null when it is absent or unpublished. */
export const getAboutPage = async () => getPublishedSitePage('about');

/** First four value cards from the about page; empty when it is unpublished. */
export const getValueCards = async () => {
  const page = await getPublishedSitePage('about');
  return page?.content.valueCards.slice(0, 4) ?? [];
};

export const getHighlights = async () => {
  const [row, rooms] = await Promise.all([
    requireHotel(),
    countActiveRoomTypes(),
  ]);
  return { year: row.yearEstablished, rooms };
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

export const getRoomAmenities = cache(
  async (): Promise<{ key: AmenityKey; label: string }[]> =>
    (await getCommonRoomAmenityRows()).map(({ key, label }) => ({
      key: key as AmenityKey,
      label,
    })),
);

/** Checkout extras sorted alphabetically by name. */
export const getExtras = async (): Promise<ExtraItem[]> => {
  const rows = await listExtras();
  return rows.map(mapExtra).sort((a, b) => a.name.localeCompare(b.name));
};

export const getGalleryImages = cache(async (): Promise<GalleryImageRecord[]> =>
  (await getGalleryRows()).map(mapGalleryImage),
);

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

/**
 * Published policy pages, restricted to the known `POLICY_SLUGS` and ordered by
 * that list rather than by arbitrary DB order.
 */
export const getPolicyPages = cache(async (): Promise<PolicyPage[]> => {
  const pages = new Map(
    (await listPublishedPolicyPages(POLICY_SLUGS)).map((row) => [
      row.slug,
      row,
    ]),
  );
  return POLICY_SLUGS.flatMap((slug) => {
    const row = pages.get(slug);
    const page = row && mapPolicyPage(row);
    return page ? [page] : [];
  });
});

export type PolicyPageState =
  | { status: 'published'; page: PolicyPage }
  | { status: 'unpublished' }
  | { status: 'missing' };

/** Distinguishes a draft policy from one that has never been seeded. */
export const getPolicyPageState = async (
  slug: PolicySlug,
): Promise<PolicyPageState> => {
  const row = await sitePage(slug);
  if (!row || row.template !== 'policy') return { status: 'missing' };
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
  featuredRoomCards(await getPublicRooms());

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
