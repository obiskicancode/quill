import { eq } from 'drizzle-orm';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { publicImageCleanup } from '@/db/schema';

import {
  createUploadStorage,
  PUBLIC_UPLOAD_PURPOSES,
  uploadDestination,
  type PublicUploadPurpose,
} from './destinations';
import {
  isGeneratedPublicImageKey,
  publicImageUploadGraceMs,
} from './public-image-keys';

export function publicAssetStorage(purpose: PublicUploadPurpose) {
  return createUploadStorage(purpose);
}

export async function uploadPublicAsset(
  purpose: PublicUploadPurpose,
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<string> {
  const storage = publicAssetStorage(purpose);
  if (!storage.isConfigured())
    throw new Error(ERROR_MESSAGES.UPLOAD_STORAGE_UNCONFIGURED(purpose));
  const url = storage.publicUrl(key);
  const managed = isGeneratedPublicImageKey(key);
  if (managed) {
    await db
      .insert(publicImageCleanup)
      .values({
        url,
        availableAt: new Date(Date.now() + publicImageUploadGraceMs),
      })
      .onConflictDoNothing();
  }

  const versionId = await storage.putObject({
    key,
    body,
    contentType,
    contentLength: body.byteLength,
  });

  if (managed && versionId) {
    try {
      await db
        .update(publicImageCleanup)
        .set({ versionId })
        .where(eq(publicImageCleanup.url, url));
    } catch (error) {
      await storage
        .deleteObject(key, AbortSignal.timeout(4000), versionId)
        .catch(() => undefined);
      throw error;
    }
  }
  return url;
}

export async function queueFailedPublicUploads(urls: string[]) {
  const candidates = urls
    .filter((url) => {
      const asset = publicAssetLocation(url);
      return asset && isGeneratedPublicImageKey(asset.key);
    })
    .map((url) => ({ url }));
  if (!candidates.length) return;

  await db
    .insert(publicImageCleanup)
    .values(candidates)
    .onConflictDoUpdate({
      target: publicImageCleanup.url,
      set: { availableAt: new Date() },
    });
}

export function publicAssetLocation(url: string):
  | {
      key: string;
      purpose: PublicUploadPurpose;
      provider: 'local' | 'oracle';
    }
  | undefined {
  if (url.startsWith('/uploads/')) {
    const key = url.slice('/uploads/'.length);
    const purpose = PUBLIC_UPLOAD_PURPOSES.find((item) =>
      key.startsWith(`${item}/`),
    );
    if (!purpose || !/^[a-z]+\/[a-zA-Z0-9_-]+\.(webp|png)$/.test(key)) return;
    return { key, purpose, provider: 'local' };
  }

  for (const purpose of PUBLIC_UPLOAD_PURPOSES) {
    const base = uploadDestination(purpose).publicBaseUrl?.replace(/\/+$/, '');
    if (!base || !url.startsWith(`${base}/`)) continue;
    const key = url.slice(base.length + 1);
    if (
      !/^[a-z]+\/[a-zA-Z0-9_-]+\.(webp|png)$/.test(key) ||
      !key.startsWith(`${purpose}/`)
    )
      continue;
    return { key, purpose, provider: 'oracle' };
  }
}

export async function deletePublicAsset(
  url: string,
  signal?: AbortSignal,
  versionId?: string,
): Promise<void> {
  const location = publicAssetLocation(url);
  if (
    !location ||
    (location.provider === 'local' && !config.STORAGE.LOCAL_ENABLED)
  )
    return;
  await createUploadStorage(location.purpose, location.provider).deleteObject(
    location.key,
    signal,
    versionId,
  );
}
