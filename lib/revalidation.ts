import { revalidatePath, revalidateTag } from 'next/cache';

import { logger } from '@/lib/logger';

/**
 * Revalidates public settings, policies, content and navigation tags.
 * Called whenever hotel details, policies, branding, or pricing settings change.
 */
export async function revalidatePublicSettings(): Promise<void> {
  const tags = ['settings', 'hotel', 'policies', 'rooms', 'content'];
  for (const tag of tags) {
    try {
      revalidateTag(tag);
    } catch (error) {
      logger.log(
        process.env.NODE_ENV === 'production' ? 'warn' : 'debug',
        'cache.tag_revalidation_failed',
        { error, tag },
      );
    }
  }

  const paths = [
    '/',
    '/contact',
    '/rooms',
    '/terms',
    '/privacy',
    '/cancellation',
  ];
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch (error) {
      logger.log(
        process.env.NODE_ENV === 'production' ? 'warn' : 'debug',
        'cache.path_revalidation_failed',
        { error, path },
      );
    }
  }
}
