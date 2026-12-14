import { and, asc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';

import { config } from '@/config';
import { db } from '@/db';
import { galleryImages, publicImageCleanup } from '@/db/schema';
import { logger } from '@/lib/logger';

import { deletePublicAsset, publicAssetLocation } from './assets';
import { isGeneratedPublicImageKey } from './public-image-keys';
import { readPublicImageReferences } from './public-image-references';

async function removeDetachedImage(url: string, now: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(880183947) AS locked`,
    );
    if (!rows[0]?.locked) return false;

    // Hold new image references until the delete completes. A busy editor wins
    // immediately and the next maintenance run rechecks the candidate.
    await tx.execute(sql`
      LOCK TABLE facilities, gallery_images, hotel_settings, nearby_attractions,
        room_types, site_pages, team_members, testimonials
      IN SHARE ROW EXCLUSIVE MODE NOWAIT
    `);
    const [entry] = await tx
      .select()
      .from(publicImageCleanup)
      .where(eq(publicImageCleanup.url, url));
    if (!entry?.availableAt || entry.availableAt.getTime() > now) return false;

    const location = publicAssetLocation(url);
    let removed = false;
    if (
      location &&
      isGeneratedPublicImageKey(location.key) &&
      (location.provider !== 'local' || config.STORAGE.LOCAL_ENABLED)
    ) {
      const [legacy] =
        entry.legacyAttachment && location.purpose === 'gallery'
          ? await tx
              .select({ id: galleryImages.id })
              .from(galleryImages)
              .where(
                and(
                  eq(galleryImages.imageUrl, url),
                  eq(galleryImages.isActive, false),
                  eq(galleryImages.altText, ''),
                  eq(galleryImages.createdAt, galleryImages.updatedAt),
                  inArray(galleryImages.category, [
                    'other',
                    'facilities',
                    'surroundings',
                  ]),
                  isNull(galleryImages.caption),
                  isNull(galleryImages.roomTypeId),
                  isNull(galleryImages.facilityId),
                ),
              )
              .limit(1)
          : [];
      const referenced = await readPublicImageReferences(tx, legacy?.id);
      if (!referenced.has(location.key)) {
        if (legacy) {
          await tx.delete(galleryImages).where(eq(galleryImages.id, legacy.id));
        }
        await deletePublicAsset(
          url,
          AbortSignal.timeout(4000),
          entry.versionId ?? undefined,
        );
        removed = true;
      } else if (entry.versionId || entry.legacyAttachment) {
        await tx
          .update(publicImageCleanup)
          .set({ availableAt: null })
          .where(eq(publicImageCleanup.url, url));
        return false;
      }
    }
    await tx.delete(publicImageCleanup).where(eq(publicImageCleanup.url, url));
    return removed;
  });
}

export async function prunePublicImages(now = Date.now()): Promise<number> {
  const entries = await db
    .select({ url: publicImageCleanup.url })
    .from(publicImageCleanup)
    .where(lte(publicImageCleanup.availableAt, new Date(now)))
    .orderBy(asc(publicImageCleanup.availableAt), asc(publicImageCleanup.url))
    .limit(20);

  let removed = 0;
  for (const { url } of entries) {
    try {
      if (await removeDetachedImage(url, now)) removed++;
    } catch (error) {
      await db
        .update(publicImageCleanup)
        .set({ availableAt: new Date(now + 60_000) })
        .where(
          and(
            eq(publicImageCleanup.url, url),
            lte(publicImageCleanup.availableAt, new Date(now)),
          ),
        );
      logger.warn('storage.image_cleanup_retry', { error });
    }
  }

  return removed;
}
