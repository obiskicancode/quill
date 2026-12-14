import { sql } from 'drizzle-orm';

import type { db } from '@/db';

import { referencedPublicImageKeys } from './public-image-keys';

export async function readPublicImageReferences(
  executor: Pick<typeof db, 'execute'>,
  ignoreGalleryId?: string,
): Promise<Set<string>> {
  const result = await executor.execute<{ images: string | null }>(sql`
    SELECT jsonb_build_array(hero_image_url, og_image_url, content)::text AS images FROM site_pages
    UNION ALL SELECT jsonb_build_array(logo_url, favicon_url, hero_image_url, default_og_image_url, site_config)::text FROM hotel_settings
    UNION ALL SELECT jsonb_build_array(image_url, thumbnail_url)::text FROM gallery_images
      ${ignoreGalleryId ? sql`WHERE id <> ${ignoreGalleryId}` : sql``}
    UNION ALL SELECT cover_image_url FROM room_types
    UNION ALL SELECT image_url FROM facilities
    UNION ALL SELECT image_url FROM nearby_attractions
    UNION ALL SELECT image_url FROM team_members
    UNION ALL SELECT image_url FROM testimonials
  `);
  const keys = new Set<string>();
  for (const { images } of result.rows) {
    if (!images) continue;
    for (const key of referencedPublicImageKeys(images)) keys.add(key);
  }
  return keys;
}
