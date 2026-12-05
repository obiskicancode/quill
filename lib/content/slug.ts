/**
 * Converts any human title/name into a URL-safe, lowercase, hyphenated slug.
 */
export function slugify(text: string): string {
  return text
    .toString()
    .normalize('NFD') // decompose accented letters
    .replace(/[\u0300-\u036f]/g, '') // remove accent diacritics
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '') // remove non-alphanumeric characters
    .replace(/[\s_-]+/g, '-') // collapse whitespace and underscores into single hyphens
    .replace(/^-+|-+$/g, ''); // strip leading/trailing hyphens
}

/**
 * Checks whether changing the slug of an existing facility is permitted.
 * If the facility is already published/active and the slug changed, explicit confirmation is required.
 */
export function validateFacilitySlugLock(params: {
  isPublished: boolean;
  currentSlug: string;
  newSlug?: string;
  confirmSlugChange?: boolean;
}): { allowed: boolean; reason?: string } {
  const { isPublished, currentSlug, newSlug, confirmSlugChange } = params;

  if (!newSlug || newSlug === currentSlug) {
    return { allowed: true };
  }

  if (isPublished && !confirmSlugChange) {
    return {
      allowed: false,
      reason:
        'This facility is already published. Changing its URL slug may break existing links and bookmarks. Please confirm the change to proceed.',
    };
  }

  return { allowed: true };
}
