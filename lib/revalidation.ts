import { revalidatePath, revalidateTag } from 'next/cache';

/**
 * Revalidates public settings, policies, content and navigation tags.
 * Called whenever hotel details, policies, branding, or pricing settings change.
 */
export async function revalidatePublicSettings(): Promise<void> {
  const tags = ['settings', 'hotel', 'policies', 'rooms', 'content'];
  for (const tag of tags) {
    try {
      revalidateTag(tag);
    } catch {
      // Ignore during development or testing without next cache active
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
    } catch {
      // Ignore in non-request contexts
    }
  }
}
