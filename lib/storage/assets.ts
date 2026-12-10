import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';

import {
  createUploadStorage,
  PUBLIC_UPLOAD_PURPOSES,
  uploadDestination,
  type PublicUploadPurpose,
} from './destinations';
import { createStorageProvider } from './factory';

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
  await storage.putObject({
    key,
    body,
    contentType,
    contentLength: body.byteLength,
  });
  return url;
}

export async function deletePublicAsset(url: string): Promise<void> {
  if (url.startsWith('/uploads/')) {
    if (!config.STORAGE.LOCAL_ENABLED) return;
    const key = decodeURIComponent(url.slice('/uploads/'.length));
    if (!/^(rooms|gallery|brand)\/[a-zA-Z0-9_-]+\.(webp|png)$/.test(key))
      return;
    const purpose = key.split('/')[0] as PublicUploadPurpose;
    await createStorageProvider(
      uploadDestination(purpose),
      'local',
    ).deleteObject(key);
    return;
  }
  for (const purpose of PUBLIC_UPLOAD_PURPOSES) {
    const destination = uploadDestination(purpose);
    const base = destination.publicBaseUrl?.replace(/\/+$/, '');
    if (!base || !url.startsWith(`${base}/`)) continue;
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!new RegExp(`^${purpose}/[a-zA-Z0-9_-]+\\.(webp|png)$`).test(key))
      continue;
    await createStorageProvider(destination, 'oracle').deleteObject(key);
    return;
  }
}
