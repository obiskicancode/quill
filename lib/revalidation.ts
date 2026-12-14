import { revalidatePath, revalidateTag } from 'next/cache';

import { config } from '@/config';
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
        config.isProd ? 'warn' : 'debug',
        'cache.tag_revalidation_failed',
        { error, tag },
      );
    }
  }

  const paths = [
    '/',
    '/contact',
    '/rooms',
    '/enquiry',
    '/terms',
    '/privacy',
    '/cancellation',
  ];
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch (error) {
      logger.log(
        config.isProd ? 'warn' : 'debug',
        'cache.path_revalidation_failed',
        { error, path },
      );
    }
  }
}
