/**
 * Persistence for editable site content: pages and revisions, facilities,
 * gallery, testimonials, FAQs, team members and nearby attractions.
 */

import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  facilities,
  faqs,
  galleryImages,
  nearbyAttractions,
  roomTypes,
  sitePageRevisions,
  sitePages,
  teamMembers,
  testimonials,
} from '@/db/schema';
import type {
  Facility,
  Faq,
  GalleryImage,
  NearbyAttraction,
  NewFacility,
  NewFaq,
  NewGalleryImage,
  NewNearbyAttraction,
  NewSitePage,
  NewSitePageRevision,
  NewTeamMember,
  NewTestimonial,
  SitePage,
  SitePageRevision,
  TeamMember,
  Testimonial,
} from '@/db/types';
import { checkGalleryImageDeleteDependencies } from '@/lib/content/delete-dependencies';
import type { ContentHubSummary } from '@/types/content-admin.types';

/** Lists site pages newest-first for the admin content table. */
export async function listSitePages(): Promise<SitePage[]> {
  return db.select().from(sitePages).orderBy(desc(sitePages.createdAt));
}

/** Lists editable pages with the most recent revision editor in one query. */
export async function listAdminSitePages() {
  return db
    .select({
      id: sitePages.id,
      slug: sitePages.slug,
      title: sitePages.title,
      status: sitePages.status,
      updatedAt: sitePages.updatedAt,
      editorFirstName: sql<string | null>`(
        select staff.first_name from site_page_revisions revision
        left join staff_users staff on staff.id = revision.edited_by
        where revision.page_id = ${sitePages.id}
        order by revision.created_at desc, revision.id desc limit 1
      )`,
      editorLastName: sql<string | null>`(
        select staff.last_name from site_page_revisions revision
        left join staff_users staff on staff.id = revision.edited_by
        where revision.page_id = ${sitePages.id}
        order by revision.created_at desc, revision.id desc limit 1
      )`,
    })
    .from(sitePages)
    .orderBy(asc(sitePages.slug));
}

/** Loads an FAQ by id, including inactive entries. */
export async function getFaqById(id: string): Promise<Faq | null> {
  const [row] = await db.select().from(faqs).where(eq(faqs.id, id)).limit(1);
  return row ?? null;
}

/** Deletes an FAQ and returns the deleted row when it existed. */
export async function deleteFaq(id: string): Promise<Faq | null> {
  const [row] = await db.delete(faqs).where(eq(faqs.id, id)).returning();
  return row ?? null;
}

/** Lists all FAQs in the same order used by the admin editor. */
export async function listAdminFaqs(): Promise<Faq[]> {
  return db
    .select()
    .from(faqs)
    .orderBy(asc(faqs.sortOrder), asc(faqs.createdAt));
}

/** Creates an FAQ after the current last sort position. */
export async function createAdminFaq(
  data: Omit<NewFaq, 'sortOrder'>,
): Promise<Faq> {
  const [maxOrder] = await db
    .select({ max: sql<number>`coalesce(max(${faqs.sortOrder}), 0)` })
    .from(faqs);
  return createFaq({ ...data, sortOrder: (maxOrder?.max ?? 0) + 1 });
}

/** Lists all nearby attractions in admin order. */
export async function listAdminNearbyAttractions(): Promise<
  NearbyAttraction[]
> {
  return db
    .select()
    .from(nearbyAttractions)
    .orderBy(
      asc(nearbyAttractions.sortOrder),
      asc(nearbyAttractions.createdAt),
    );
}

/** Lists all team members in admin order. */
export async function listAdminTeamMembers(): Promise<TeamMember[]> {
  return db
    .select()
    .from(teamMembers)
    .orderBy(asc(teamMembers.sortOrder), asc(teamMembers.createdAt));
}

/** Lists facilities with linked gallery counts in admin display order. */
export async function listAdminFacilities() {
  return db
    .select({
      facility: facilities,
      linkedGalleryCount: sql<number>`count(${galleryImages.id})::int`,
    })
    .from(facilities)
    .leftJoin(galleryImages, eq(facilities.id, galleryImages.facilityId))
    .groupBy(facilities.id)
    .orderBy(asc(facilities.sortOrder), asc(facilities.name));
}

/** Lists testimonials joined to their optional room type for admin display. */
export async function listAdminTestimonialsWithRoomType() {
  return db
    .select({ t: testimonials, roomName: roomTypes.name })
    .from(testimonials)
    .leftJoin(roomTypes, eq(testimonials.roomTypeId, roomTypes.id))
    .orderBy(asc(testimonials.sortOrder), asc(testimonials.createdAt));
}

/** Loads a team member by id, including inactive entries. */
export async function getTeamMemberById(
  id: string,
): Promise<TeamMember | null> {
  const [row] = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.id, id))
    .limit(1);
  return row ?? null;
}

/** Lists all testimonials in admin order. */
export async function listAdminTestimonials(): Promise<Testimonial[]> {
  return db
    .select()
    .from(testimonials)
    .orderBy(asc(testimonials.sortOrder), asc(testimonials.createdAt));
}

/** Loads a testimonial by id, including inactive entries. */
export async function getTestimonialById(
  id: string,
): Promise<Testimonial | null> {
  const [row] = await db
    .select()
    .from(testimonials)
    .where(eq(testimonials.id, id))
    .limit(1);
  return row ?? null;
}

/** Counts active featured testimonials, optionally excluding one row. */
export async function countActiveFeaturedTestimonials(
  excludeId?: string,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(testimonials)
    .where(
      excludeId
        ? sql`${testimonials.isFeatured} = true and ${testimonials.isActive} = true and ${testimonials.id} <> ${excludeId}`
        : sql`${testimonials.isFeatured} = true and ${testimonials.isActive} = true`,
    );
  return row?.count ?? 0;
}

/** Loads a gallery image by id. */
export async function getGalleryImageById(
  id: string,
): Promise<GalleryImage | null> {
  const [row] = await db
    .select()
    .from(galleryImages)
    .where(eq(galleryImages.id, id))
    .limit(1);
  return row ?? null;
}

/** Reads the largest current sort position for supported admin collections. */
export async function getNextAdminContentSortOrder(
  collection: 'facility' | 'team' | 'testimonial',
): Promise<number> {
  const [row] = await (collection === 'facility'
    ? db
        .select({ max: sql<number>`coalesce(max(${facilities.sortOrder}), 0)` })
        .from(facilities)
    : collection === 'team'
      ? db
          .select({
            max: sql<number>`coalesce(max(${teamMembers.sortOrder}), 0)`,
          })
          .from(teamMembers)
      : db
          .select({
            max: sql<number>`coalesce(max(${testimonials.sortOrder}), 0)`,
          })
          .from(testimonials));
  return (row?.max ?? 0) + 1;
}

/** Creates a nearby attraction after the current last sort position. */
export async function createAdminNearbyAttraction(
  data: Omit<NewNearbyAttraction, 'sortOrder'>,
): Promise<NearbyAttraction> {
  const [maxOrder] = await db
    .select({
      max: sql<number>`coalesce(max(${nearbyAttractions.sortOrder}), 0)`,
    })
    .from(nearbyAttractions);
  return createNearbyAttraction({
    ...data,
    sortOrder: (maxOrder?.max ?? 0) + 1,
  });
}

/** Loads a nearby attraction by id, including inactive entries. */
export async function getNearbyAttractionById(
  id: string,
): Promise<NearbyAttraction | null> {
  const [row] = await db
    .select()
    .from(nearbyAttractions)
    .where(eq(nearbyAttractions.id, id))
    .limit(1);
  return row ?? null;
}

/** Deletes a nearby attraction and returns the removed row. */
export async function deleteNearbyAttraction(
  id: string,
): Promise<NearbyAttraction | null> {
  const [row] = await db
    .delete(nearbyAttractions)
    .where(eq(nearbyAttractions.id, id))
    .returning();
  return row ?? null;
}

const sortableContentTables = {
  attraction: 'nearby_attractions',
  facility: 'facilities',
  faq: 'faqs',
  team: 'team_members',
  testimonial: 'testimonials',
} as const;

/** Reorders a complete admin content collection in one transaction. */
export async function reorderAdminContent(
  collection: keyof typeof sortableContentTables,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const tableName = sortableContentTables[collection];
  const values = ids.map((id, index) => sql`(${id}::uuid, ${index + 1})`);
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      update ${sql.raw(tableName)} as content
      set sort_order = ordered.sort_order, updated_at = now()
      from (values ${sql.join(values, sql`, `)}) as ordered(id, sort_order)
      where content.id = ordered.id
    `);
  });
}

/** Reorders a selected gallery subset while preserving its global positions. */
export async function reorderAdminGallerySubset(
  ids: string[],
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: galleryImages.id, sortOrder: galleryImages.sortOrder })
      .from(galleryImages)
      .where(inArray(galleryImages.id, ids))
      .orderBy(asc(galleryImages.id))
      .for('update');
    if (rows.length !== ids.length) return false;
    const positions = rows
      .map(({ sortOrder }) => sortOrder)
      .sort((a, b) => a - b);
    for (const [index, id] of ids.entries()) {
      await tx
        .update(galleryImages)
        .set({ sortOrder: positions[index], updatedAt: new Date() })
        .where(eq(galleryImages.id, id));
    }
    return true;
  });
}

/** Returns the admin content hub totals without loading every row. */
export async function getAdminContentHubSummary(): Promise<ContentHubSummary> {
  const [
    pages,
    facilityRows,
    galleryRows,
    testimonialRows,
    faqRows,
    teamRows,
    attractionRows,
  ] = await Promise.all([
    db
      .select({
        published: sql<number>`count(*) filter (where ${sitePages.status} = 'published')::int`,
        draft: sql<number>`count(*) filter (where ${sitePages.status} = 'draft')::int`,
        total: sql<number>`count(*)::int`,
        lastUpdatedAt: sql<Date | null>`max(${sitePages.updatedAt})`,
      })
      .from(sitePages),
    ...[
      {
        table: facilities,
        active: facilities.isActive,
        updated: facilities.updatedAt,
      },
      {
        table: galleryImages,
        active: galleryImages.isActive,
        updated: galleryImages.updatedAt,
      },
      {
        table: testimonials,
        active: testimonials.isActive,
        updated: testimonials.updatedAt,
      },
      { table: faqs, active: faqs.isActive, updated: faqs.updatedAt },
      {
        table: teamMembers,
        active: teamMembers.isActive,
        updated: teamMembers.updatedAt,
      },
      {
        table: nearbyAttractions,
        active: nearbyAttractions.isActive,
        updated: nearbyAttractions.updatedAt,
      },
    ].map(({ table, active, updated }) =>
      db
        .select({
          published: sql<number>`count(*) filter (where ${active})::int`,
          draft: sql<number>`count(*) filter (where not ${active})::int`,
          total: sql<number>`count(*)::int`,
          lastUpdatedAt: sql<Date | null>`max(${updated})`,
        })
        .from(table),
    ),
  ]);

  const summary = (row: {
    published: number;
    draft: number;
    total: number;
    lastUpdatedAt: Date | null;
  }) => ({
    published: row.published,
    draft: row.draft,
    total: row.total,
    lastUpdatedAt: row.lastUpdatedAt
      ? new Date(row.lastUpdatedAt).toISOString()
      : null,
  });

  return {
    pages: summary(pages[0]),
    facilities: summary(facilityRows[0]),
    gallery: summary(galleryRows[0]),
    testimonials: summary(testimonialRows[0]),
    faqs: summary(faqRows[0]),
    team: summary(teamRows[0]),
    attractions: summary(attractionRows[0]),
  };
}

/** Loads a site page by slug. */
export async function getSitePageBySlug(
  slug: string,
): Promise<SitePage | null> {
  const [row] = await db
    .select()
    .from(sitePages)
    .where(eq(sitePages.slug, slug))
    .limit(1);
  return row ?? null;
}

/** Loads a site page by id. */
export async function getSitePageById(id: string): Promise<SitePage | null> {
  const [row] = await db
    .select()
    .from(sitePages)
    .where(eq(sitePages.id, id))
    .limit(1);
  return row ?? null;
}

/** Creates a site page and returns the inserted row. */
export async function createSitePage(data: NewSitePage): Promise<SitePage> {
  const [row] = await db.insert(sitePages).values(data).returning();
  return row;
}

/** Updates a site page, refreshing `updatedAt`; null when it is missing. */
export async function updateSitePage(
  id: string,
  data: Partial<NewSitePage>,
): Promise<SitePage | null> {
  const [row] = await db
    .update(sitePages)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(sitePages.id, id))
    .returning();
  return row ?? null;
}

/** Lists a page's saved revisions, newest first. */
export async function listSitePageRevisions(
  pageId: string,
): Promise<SitePageRevision[]> {
  return db
    .select()
    .from(sitePageRevisions)
    .where(eq(sitePageRevisions.pageId, pageId))
    .orderBy(desc(sitePageRevisions.createdAt));
}

/** Stores a page revision snapshot. */
export async function addSitePageRevision(
  data: NewSitePageRevision,
): Promise<SitePageRevision> {
  const [row] = await db.insert(sitePageRevisions).values(data).returning();
  return row;
}

/** Lists facilities, active-only by default. */
export async function listFacilities(activeOnly = true): Promise<Facility[]> {
  if (activeOnly) {
    return db.select().from(facilities).where(eq(facilities.isActive, true));
  }
  return db.select().from(facilities);
}

/** Creates a facility and returns the inserted row. */
export async function createFacility(data: NewFacility): Promise<Facility> {
  const [row] = await db.insert(facilities).values(data).returning();
  return row;
}

/** Loads a facility by id, including inactive entries. */
export async function getFacilityById(id: string): Promise<Facility | null> {
  const [row] = await db
    .select()
    .from(facilities)
    .where(eq(facilities.id, id))
    .limit(1);
  return row ?? null;
}

/** Deletes a facility and returns the deleted row when present. */
export async function deleteFacility(id: string): Promise<Facility | null> {
  const [row] = await db
    .delete(facilities)
    .where(eq(facilities.id, id))
    .returning();
  return row ?? null;
}

/** Clears the facility foreign key from its linked gallery images. */
export async function detachGalleryImagesFromFacility(
  id: string,
): Promise<void> {
  await db
    .update(galleryImages)
    .set({ facilityId: null })
    .where(eq(galleryImages.facilityId, id));
}

/** Updates a facility, refreshing `updatedAt`; null when it is missing. */
export async function updateFacility(
  id: string,
  data: Partial<NewFacility>,
): Promise<Facility | null> {
  const [row] = await db
    .update(facilities)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(facilities.id, id))
    .returning();
  return row ?? null;
}

/** Lists gallery images, active-only by default. */
export async function listGalleryImages(
  activeOnly = true,
): Promise<GalleryImage[]> {
  if (activeOnly) {
    return db
      .select()
      .from(galleryImages)
      .where(eq(galleryImages.isActive, true));
  }
  return db.select().from(galleryImages);
}

/** Creates a gallery image and returns the inserted row. */
export async function createGalleryImage(
  data: NewGalleryImage,
): Promise<GalleryImage> {
  const [row] = await db.insert(galleryImages).values(data).returning();
  return row;
}

/** Returns the next sort position for a newly uploaded gallery image. */
export async function getNextGallerySortOrder(): Promise<number> {
  const [row] = await db
    .select({ max: sql<number>`coalesce(max(${galleryImages.sortOrder}), 0)` })
    .from(galleryImages);
  return (row?.max ?? 0) + 1;
}

/** Loads a filtered, paginated gallery page and its usage flags. */
export async function getAdminGalleryPage(params: {
  category?: NewGalleryImage['category'];
  roomTypeId?: string;
  facilityId?: string;
  status?: 'published' | 'draft';
  search?: string;
  page: number;
  limit: number;
}) {
  const conditions = [];
  if (params.category)
    conditions.push(eq(galleryImages.category, params.category));
  if (params.roomTypeId)
    conditions.push(eq(galleryImages.roomTypeId, params.roomTypeId));
  if (params.facilityId)
    conditions.push(eq(galleryImages.facilityId, params.facilityId));
  if (params.status)
    conditions.push(eq(galleryImages.isActive, params.status === 'published'));
  if (params.search?.trim()) {
    const term = `%${params.search.trim()}%`;
    conditions.push(
      or(
        ilike(galleryImages.altText, term),
        ilike(galleryImages.caption, term),
        ilike(galleryImages.title, term),
      ),
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const [filtered, all, rows, ogPages, roomCovers] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(galleryImages)
      .where(where),
    db.select({ count: sql<number>`count(*)` }).from(galleryImages),
    db
      .select({
        image: galleryImages,
        roomName: roomTypes.name,
        facilityName: facilities.name,
      })
      .from(galleryImages)
      .leftJoin(roomTypes, eq(galleryImages.roomTypeId, roomTypes.id))
      .leftJoin(facilities, eq(galleryImages.facilityId, facilities.id))
      .where(where)
      .orderBy(asc(galleryImages.sortOrder), desc(galleryImages.createdAt))
      .limit(params.limit)
      .offset((params.page - 1) * params.limit),
    db.select({ ogImageUrl: sitePages.ogImageUrl }).from(sitePages),
    db.select({ coverImageUrl: roomTypes.coverImageUrl }).from(roomTypes),
  ]);
  return {
    rows,
    totalFiltered: Number(filtered[0]?.count ?? 0),
    overallTotal: Number(all[0]?.count ?? 0),
    ogUrls: new Set(
      ogPages
        .map((row) => row.ogImageUrl)
        .filter((value): value is string => Boolean(value)),
    ),
    coverUrls: new Set(
      roomCovers
        .map((row) => row.coverImageUrl)
        .filter((value): value is string => Boolean(value)),
    ),
  };
}

/** Performs a validated bulk gallery update and returns per-image delete guards. */
export async function applyAdminGalleryBulkAction(params: {
  ids: string[];
  action:
    | 'categorize'
    | 'set_room_type'
    | 'set_facility'
    | 'publish'
    | 'unpublish'
    | 'delete';
  category?: NewGalleryImage['category'];
  roomTypeId?: string | null;
  facilityId?: string | null;
}) {
  const targetImages = await db
    .select()
    .from(galleryImages)
    .where(inArray(galleryImages.id, params.ids));
  const blocked: Array<{ id: string; reason: string }> = [];
  if (!targetImages.length) return { targetImages, modifiedCount: 0, blocked };

  switch (params.action) {
    case 'categorize':
      await db
        .update(galleryImages)
        .set({ category: params.category!, updatedAt: new Date() })
        .where(inArray(galleryImages.id, params.ids));
      return { targetImages, modifiedCount: targetImages.length, blocked };
    case 'set_room_type':
      await db
        .update(galleryImages)
        .set({ roomTypeId: params.roomTypeId ?? null, updatedAt: new Date() })
        .where(inArray(galleryImages.id, params.ids));
      return { targetImages, modifiedCount: targetImages.length, blocked };
    case 'set_facility':
      await db
        .update(galleryImages)
        .set({ facilityId: params.facilityId ?? null, updatedAt: new Date() })
        .where(inArray(galleryImages.id, params.ids));
      return { targetImages, modifiedCount: targetImages.length, blocked };
    case 'publish': {
      const eligible = targetImages.filter((image) => image.altText?.trim());
      for (const image of targetImages) {
        if (!image.altText?.trim())
          blocked.push({
            id: image.id,
            reason:
              ERROR_MESSAGES.MISSING_ALT_TEXT_ALT_TEXT_IS_REQUIRED_BEFORE_PUBLISHING,
          });
      }
      if (eligible.length)
        await db
          .update(galleryImages)
          .set({ isActive: true, updatedAt: new Date() })
          .where(
            inArray(
              galleryImages.id,
              eligible.map(({ id }) => id),
            ),
          );
      return { targetImages, modifiedCount: eligible.length, blocked };
    }
    case 'unpublish':
      await db
        .update(galleryImages)
        .set({ isActive: false, updatedAt: new Date() })
        .where(inArray(galleryImages.id, params.ids));
      return { targetImages, modifiedCount: targetImages.length, blocked };
    case 'delete': {
      const deletable = [];
      for (const image of targetImages) {
        const dependency = await checkGalleryImageDeleteDependencies(image.id);
        if (dependency.canDelete) deletable.push(image);
        else
          blocked.push({
            id: image.id,
            reason: dependency.blockingReasons.join(' '),
          });
      }
      if (deletable.length)
        await db.delete(galleryImages).where(
          inArray(
            galleryImages.id,
            deletable.map(({ id }) => id),
          ),
        );
      return {
        targetImages: deletable,
        modifiedCount: deletable.length,
        blocked,
      };
    }
  }
}

/** Updates a gallery image, refreshing `updatedAt`; null when missing. */
export async function updateGalleryImage(
  id: string,
  data: Partial<NewGalleryImage>,
): Promise<GalleryImage | null> {
  const [row] = await db
    .update(galleryImages)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(galleryImages.id, id))
    .returning();
  return row ?? null;
}

/** Deletes a gallery image and returns the deleted row when present. */
export async function deleteGalleryImage(
  id: string,
): Promise<GalleryImage | null> {
  const [row] = await db
    .delete(galleryImages)
    .where(eq(galleryImages.id, id))
    .returning();
  return row ?? null;
}

/** Lists testimonials, active-only by default. */
export async function listTestimonials(
  activeOnly = true,
): Promise<Testimonial[]> {
  if (activeOnly) {
    return db
      .select()
      .from(testimonials)
      .where(eq(testimonials.isActive, true));
  }
  return db.select().from(testimonials);
}

/** Creates a testimonial and returns the inserted row. */
export async function createTestimonial(
  data: NewTestimonial,
): Promise<Testimonial> {
  const [row] = await db.insert(testimonials).values(data).returning();
  return row;
}

/** Updates a testimonial, refreshing `updatedAt`; null when it is missing. */
export async function updateTestimonial(
  id: string,
  data: Partial<NewTestimonial>,
): Promise<Testimonial | null> {
  const [row] = await db
    .update(testimonials)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(testimonials.id, id))
    .returning();
  return row ?? null;
}

/** Deletes a testimonial and returns the removed row. */
export async function deleteTestimonial(
  id: string,
): Promise<Testimonial | null> {
  const [row] = await db
    .delete(testimonials)
    .where(eq(testimonials.id, id))
    .returning();
  return row ?? null;
}

/** Lists FAQs, active-only by default. */
export async function listFaqs(activeOnly = true): Promise<Faq[]> {
  if (activeOnly) {
    return db.select().from(faqs).where(eq(faqs.isActive, true));
  }
  return db.select().from(faqs);
}

/** Creates an FAQ and returns the inserted row. */
export async function createFaq(data: NewFaq): Promise<Faq> {
  const [row] = await db.insert(faqs).values(data).returning();
  return row;
}

/** Updates an FAQ, refreshing `updatedAt`; null when it is missing. */
export async function updateFaq(
  id: string,
  data: Partial<NewFaq>,
): Promise<Faq | null> {
  const [row] = await db
    .update(faqs)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(faqs.id, id))
    .returning();
  return row ?? null;
}

/** Lists team members, active-only by default. */
export async function listTeamMembers(
  activeOnly = true,
): Promise<TeamMember[]> {
  if (activeOnly) {
    return db.select().from(teamMembers).where(eq(teamMembers.isActive, true));
  }
  return db.select().from(teamMembers);
}

/** Creates a team member and returns the inserted row. */
export async function createTeamMember(
  data: NewTeamMember,
): Promise<TeamMember> {
  const [row] = await db.insert(teamMembers).values(data).returning();
  return row;
}

/** Updates a team member, refreshing `updatedAt`; null when it is missing. */
export async function updateTeamMember(
  id: string,
  data: Partial<NewTeamMember>,
): Promise<TeamMember | null> {
  const [row] = await db
    .update(teamMembers)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(teamMembers.id, id))
    .returning();
  return row ?? null;
}

/** Deletes a team member and returns the removed row. */
export async function deleteTeamMember(id: string): Promise<TeamMember | null> {
  const [row] = await db
    .delete(teamMembers)
    .where(eq(teamMembers.id, id))
    .returning();
  return row ?? null;
}

/** Lists nearby attractions, active-only by default. */
export async function listNearbyAttractions(
  activeOnly = true,
): Promise<NearbyAttraction[]> {
  if (activeOnly) {
    return db
      .select()
      .from(nearbyAttractions)
      .where(eq(nearbyAttractions.isActive, true));
  }
  return db.select().from(nearbyAttractions);
}

/** Creates a nearby attraction and returns the inserted row. */
export async function createNearbyAttraction(
  data: NewNearbyAttraction,
): Promise<NearbyAttraction> {
  const [row] = await db.insert(nearbyAttractions).values(data).returning();
  return row;
}

/** Updates a nearby attraction, refreshing `updatedAt`; null when missing. */
export async function updateNearbyAttraction(
  id: string,
  data: Partial<NewNearbyAttraction>,
): Promise<NearbyAttraction | null> {
  const [row] = await db
    .update(nearbyAttractions)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(nearbyAttractions.id, id))
    .returning();
  return row ?? null;
}
