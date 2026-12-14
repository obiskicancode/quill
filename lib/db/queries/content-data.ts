/**
 * Read-only content queries for the public site: hotel settings, social links,
 * amenities, gallery, testimonials, room relations, and bank accounts.
 */

import { and, asc, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { cache } from 'react';

import { db } from '@/db';
import {
  amenities,
  bankAccounts,
  galleryImages,
  hotelSettings,
  roomTypeAmenities,
  roomTypes,
  socialLinks,
  testimonials,
} from '@/db/schema';
import type { GalleryImage, Testimonial } from '@/db/types';

import {
  mapAvailabilityRoom,
  mapRoomType,
  type RoomCardRelations,
  type RoomRelations,
} from '../mappers/rooms.mapper';

/** Returns the singleton hotel settings row, or null when it is not seeded. */
export async function getHotelRow() {
  const [row] = await db
    .select()
    .from(hotelSettings)
    .where(eq(hotelSettings.id, 1))
    .limit(1);
  return row ?? null;
}

/** Returns active social links in display order. */
export async function getSocialLinkRows() {
  return db
    .select()
    .from(socialLinks)
    .where(eq(socialLinks.isActive, true))
    .orderBy(asc(socialLinks.sortOrder));
}

/** Returns amenities shared by at least half of the active room types. */
export async function getCommonRoomAmenityRows() {
  const roomCount = count(roomTypeAmenities.roomTypeId);
  return db
    .select({ key: amenities.key, label: amenities.label })
    .from(roomTypeAmenities)
    .innerJoin(roomTypes, eq(roomTypeAmenities.roomTypeId, roomTypes.id))
    .innerJoin(amenities, eq(roomTypeAmenities.amenityId, amenities.id))
    .where(and(activeRooms, eq(amenities.isActive, true)))
    .groupBy(amenities.key, amenities.label, amenities.sortOrder)
    .having(
      sql`${roomCount} * 2 >= (select count(*) from room_types where is_active)`,
    )
    .orderBy(desc(roomCount), asc(amenities.sortOrder), asc(amenities.key));
}

/** Returns published gallery images in display order. */
export async function getGalleryRows(): Promise<GalleryImage[]> {
  return db
    .select()
    .from(galleryImages)
    .where(eq(galleryImages.isActive, true))
    .orderBy(asc(galleryImages.sortOrder));
}

export async function getTestimonialRows(): Promise<Testimonial[]> {
  return db
    .select()
    .from(testimonials)
    .where(eq(testimonials.isActive, true))
    .orderBy(asc(testimonials.sortOrder));
}

function groupByRoom<T extends { roomTypeId: string | null }>(
  rows: readonly T[],
) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.roomTypeId) continue;
    const group = groups.get(row.roomTypeId);
    if (group) group.push(row);
    else groups.set(row.roomTypeId, [row]);
  }
  return groups;
}

async function getRoomCardRelations(scope: SQL): Promise<RoomCardRelations> {
  const [links, images] = await Promise.all([
    db
      .select({ roomTypeId: roomTypeAmenities.roomTypeId, amenity: amenities })
      .from(roomTypeAmenities)
      .innerJoin(amenities, eq(roomTypeAmenities.amenityId, amenities.id))
      .innerJoin(roomTypes, eq(roomTypeAmenities.roomTypeId, roomTypes.id))
      .where(and(scope, eq(amenities.isActive, true))),
    db
      .select({ image: galleryImages })
      .from(galleryImages)
      .innerJoin(roomTypes, eq(galleryImages.roomTypeId, roomTypes.id))
      .where(and(scope, eq(galleryImages.isActive, true)))
      .orderBy(asc(galleryImages.sortOrder)),
  ]);
  return {
    amenities: new Map(
      [...groupByRoom(links)].map(([id, group]) => [
        id,
        group.map(({ amenity }) => amenity),
      ]),
    ),
    images: groupByRoom(images.map(({ image }) => image)),
  };
}

export async function getRoomRelations(
  roomTypeId: string,
): Promise<RoomRelations> {
  const [card, reviews] = await Promise.all([
    getRoomCardRelations(eq(roomTypes.id, roomTypeId)),
    db
      .select()
      .from(testimonials)
      .where(eq(testimonials.roomTypeId, roomTypeId)),
  ]);
  return { ...card, testimonials: groupByRoom(reviews) };
}

const activeRooms = eq(roomTypes.isActive, true);
const roomOrder = [asc(roomTypes.sortOrder), asc(roomTypes.name)];

export const getPublicRooms = cache(async () => {
  const [rows, relations] = await Promise.all([
    db
      .select()
      .from(roomTypes)
      .where(activeRooms)
      .orderBy(...roomOrder),
    getRoomCardRelations(activeRooms),
  ]);
  return rows.map((row) => mapRoomType(row, relations));
});

export async function getAvailabilityRooms() {
  const rows = await db
    .select({
      id: roomTypes.id,
      name: roomTypes.name,
      maxAdults: roomTypes.maxAdults,
      maxChildren: roomTypes.maxChildren,
      basePriceMinor: roomTypes.basePriceMinor,
      weekendPriceMinor: roomTypes.weekendPriceMinor,
      showPrice: roomTypes.showPrice,
      minStayNights: roomTypes.minStayNights,
    })
    .from(roomTypes)
    .where(activeRooms)
    .orderBy(...roomOrder);
  return rows.map(mapAvailabilityRoom);
}

export async function getRoomTypeOptions() {
  return db
    .select({ id: roomTypes.id, name: roomTypes.name, slug: roomTypes.slug })
    .from(roomTypes)
    .where(activeRooms)
    .orderBy(...roomOrder);
}

export async function countActiveRoomTypes() {
  const [row] = await db
    .select({ total: count() })
    .from(roomTypes)
    .where(activeRooms);
  return row.total;
}

/** Returns active bank accounts in display order. */
export async function getBankAccountRows() {
  return db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.isActive, true))
    .orderBy(asc(bankAccounts.sortOrder));
}
