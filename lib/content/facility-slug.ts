import { slugify } from './slug';

/**
 * Resolves a unique slug for a facility, appending -2, -3 if colliding with another facility.
 */
export async function resolveUniqueFacilitySlug(
  baseName: string,
  existingId?: string,
): Promise<string> {
  const { db } = await import('@/db');
  const { facilities } = await import('@/db/schema');
  const { and, eq, ne } = await import('drizzle-orm');

  const baseSlug = slugify(baseName) || 'facility';
  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    const conditions = [eq(facilities.slug, candidate)];
    if (existingId) {
      conditions.push(ne(facilities.id, existingId));
    }

    const [existing] = await db
      .select({ id: facilities.id })
      .from(facilities)
      .where(and(...conditions))
      .limit(1);

    if (!existing) {
      return candidate;
    }

    counter++;
    candidate = `${baseSlug}-${counter}`;
  }
}
