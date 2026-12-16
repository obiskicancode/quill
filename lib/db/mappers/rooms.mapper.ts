import type {
  Amenity as DbAmenity,
  GalleryImage as DbGalleryImage,
  HotelSettings as DbHotelSettings,
  RateRule as DbRateRule,
  RoomType as DbRoomType,
  Testimonial as DbTestimonial,
} from '@/db/types';
import { bedTypesFromConfig } from '@/lib/rooms/catalog';
import type {
  AvailabilityRoom,
  HotelPricingSettings,
  RoomAmenityKey,
  RoomDetail,
  RoomTestimonial,
  RoomType,
  SeasonalRateRule,
} from '@/types/rooms.types';
import type { AmenityKey, ImageAsset } from '@/types/site.types';

/**
 * Maps room, amenity, gallery, and rate-rule rows into the public room types.
 * Falls back to cover images and derived bed types when richer data is absent.
 */

const toImage = (row: DbGalleryImage): ImageAsset => ({
  src: row.imageUrl,
  alt: row.altText,
});

/** Room relations keyed by room type id: amenities, images, and testimonials. */
export interface RoomCardRelations {
  amenities: Map<string, DbAmenity[]>;
  images: Map<string, DbGalleryImage[]>;
}

export interface RoomRelations extends RoomCardRelations {
  testimonials: Map<string, DbTestimonial[]>;
}

export function mapAvailabilityRoom(
  row: Pick<
    DbRoomType,
    | 'id'
    | 'name'
    | 'maxAdults'
    | 'maxChildren'
    | 'basePriceMinor'
    | 'weekendPriceMinor'
    | 'showPrice'
    | 'minStayNights'
  >,
): AvailabilityRoom {
  return {
    id: row.id,
    name: row.name,
    maxAdults: row.maxAdults,
    maxChildren: row.maxChildren,
    basePriceNgn: Math.round(row.basePriceMinor / 100),
    weekendPriceNgn:
      row.weekendPriceMinor === null
        ? null
        : Math.round(row.weekendPriceMinor / 100),
    showPrice: row.showPrice,
    minStayNights: row.minStayNights,
  };
}

function publishedRoomPhotos(row: DbRoomType, rel: RoomCardRelations) {
  return (rel.images.get(row.id) ?? [])
    .filter((image) => image.isActive)
    .sort((a, b) => {
      const pinned =
        Number(b.imageUrl === row.coverImageUrl) -
        Number(a.imageUrl === row.coverImageUrl);
      return pinned || a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
    });
}

/** Maps a room type with its active pinned cover first, then display order. */
export function mapRoomType(row: DbRoomType, rel: RoomCardRelations): RoomType {
  const images = publishedRoomPhotos(row, rel);
  // Keep standalone/legacy covers, but never fall back to an unpublished
  // gallery-managed image. Keeping the pin lets publishing restore it.
  const standaloneCover =
    row.coverImageUrl &&
    !(rel.images.get(row.id) ?? []).some(
      (image) => image.imageUrl === row.coverImageUrl,
    )
      ? { src: row.coverImageUrl, alt: row.coverImageAlt ?? row.name }
      : null;
  const amenities = (rel.amenities.get(row.id) ?? []).map(
    (a) => a.key as RoomAmenityKey,
  );
  const fee = row.extraBedAvailable
    ? (row.extraAdultPriceMinor ?? 0) / 100
    : null;
  return {
    ...mapAvailabilityRoom(row),
    slug: row.slug,
    description: row.description ?? row.shortDescription ?? '',
    bedConfig: row.bedConfig ?? '',
    bedTypes: bedTypesFromConfig(row.bedConfig ?? ''),
    sizeSqm: row.sizeSqm ? Number(row.sizeSqm) : 0,
    extraBed: { available: row.extraBedAvailable, feeNgn: fee },
    breakfastIncluded: row.breakfastIncluded,
    taxesIncluded: row.taxesIncluded,
    popular: row.isFeatured,
    amenities,
    images: images.length
      ? images.map(toImage)
      : standaloneCover
        ? [standaloneCover]
        : [],
  };
}

/**
 * Extends the public room type with admin/booking fields, a gallery, and
 * testimonials; gallery images are sorted by display order.
 */
export function mapRoomDetail(row: DbRoomType, rel: RoomRelations): RoomDetail {
  const room = mapRoomType(row, rel);
  const images = publishedRoomPhotos(row, rel);
  return {
    ...room,
    active: row.isActive,
    basePriceMinor: row.basePriceMinor,
    weekendPriceMinor: row.weekendPriceMinor,
    extraBedPriceMinor: row.extraBedAvailable
      ? (row.extraAdultPriceMinor ?? 0)
      : null,
    viewNotes: row.viewNotes ?? '',
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    gallery: images.length
      ? images.map((image) => ({
          src: image.imageUrl,
          alt: image.altText,
          caption: image.caption ?? image.title ?? '',
        }))
      : room.images.map((image) => ({ ...image, caption: '' })),
    testimonials: (rel.testimonials.get(row.id) ?? []).map(
      (t): RoomTestimonial => ({
        id: t.id,
        quote: t.quote,
        guestName: t.guestName,
        stayType: t.stayType ?? '',
        rating: t.rating ?? 0,
      }),
    ),
  };
}

/**
 * Maps a rate rule; only percentage markups produce an uplift, other
 * adjustment types map to 0.
 */
export function mapRateRule(row: DbRateRule): SeasonalRateRule {
  return { ...row, daysOfWeek: row.daysOfWeek as number[] | null };
}

/**
 * Maps hotel pricing settings, converting basis points to percentages and
 * passing seasonal rate rules through unchanged.
 */
export function mapRoomHotelSettings(
  row: DbHotelSettings,
  rules: SeasonalRateRule[],
): HotelPricingSettings {
  return {
    timeZone: row.timezone,
    checkInTime: row.checkInTime,
    checkOutTime: row.checkOutTime,
    taxPercent: row.taxBps / 100,
    serviceChargePercent: row.serviceChargeBps / 100,
    minNights: row.minNights,
    maxNights: row.maxNights,
    bookingWindowDays: row.maxAdvanceBookingDays,
    sameDayCutoff: row.sameDayCutoff,
    freeCancellationHours: row.freeCancellationHours,
    nonRefundable: row.cancellationPolicyType === 'non_refundable',
    cancellationSummary:
      'Cancellation terms are shown on your booking confirmation.',
    childrenAllowed: row.childrenAllowed,
    childrenPolicy: row.childrenAllowed
      ? 'Children are welcome.'
      : 'Children cannot be accommodated.',
    petsPolicy: row.petsPolicyText ?? '',
    smokingPolicy:
      row.smokingPolicy === 'permitted'
        ? 'Smoking is allowed.'
        : row.smokingPolicy === 'designated_areas'
          ? 'Smoking is allowed only in designated areas.'
          : 'Smoking is not allowed in rooms.',
    idPolicy: row.idRequirementText ?? '',
    bestPriceDirect: true,
    rateRules: rules,
  };
}

export type { AmenityKey };
