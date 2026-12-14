export const publicImageUploadGraceMs = 24 * 60 * 60 * 1000;

const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const generatedImageKey = new RegExp(
  `^(?:brand/(?:logo|favicon|hero|page|content)-[0-9a-f]{24}\\.(?:webp|png)|rooms/${uuid}-[0-9a-f]{12}(?:-thumb)?\\.webp|gallery/gallery-${uuid}(?:-thumb)?\\.webp)$`,
);

export function isGeneratedPublicImageKey(key: string): boolean {
  return generatedImageKey.test(key);
}

export function referencedPublicImageKeys(text: string): Set<string> {
  const keys = new Set<string>();
  for (const [, key] of text.matchAll(
    /\b((?:brand|gallery|rooms)\/[a-zA-Z0-9_-]+\.(?:webp|png))(?=$|[^a-zA-Z0-9_.-])/g,
  )) {
    if (isGeneratedPublicImageKey(key)) keys.add(key);
  }
  return keys;
}
