import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';

import { createStorageProvider, getActiveStorageProviderId } from './factory';
import type { StorageDestination } from './provider';

export type UploadPurpose = 'receipts' | 'brand' | 'rooms' | 'gallery';
export type PublicUploadPurpose = Exclude<UploadPurpose, 'receipts'>;
export const PUBLIC_UPLOAD_PURPOSES: readonly PublicUploadPurpose[] = [
  'brand',
  'rooms',
  'gallery',
];

/** Each caller explicitly selects its bucket; client input cannot select destinations. */
export function uploadDestination(purpose: UploadPurpose): StorageDestination {
  const settings = config.STORAGE.ORACLE;
  return {
    bucket: settings.BUCKETS[purpose]?.trim() ?? '',
    scope: purpose === 'receipts' ? 'private' : 'public',
    publicBaseUrl:
      purpose === 'receipts' ? undefined : settings.PUBLIC_BASE_URLS[purpose],
  };
}

export function createUploadStorage(
  purpose: UploadPurpose,
  provider = getActiveStorageProviderId(),
) {
  const destination = uploadDestination(purpose);
  if (
    provider.trim().toLowerCase() === 'oracle' &&
    destination.bucket &&
    Object.entries(config.STORAGE.ORACLE.BUCKETS).some(
      ([other, bucket]) =>
        other !== purpose && bucket?.trim() === destination.bucket,
    )
  ) {
    throw new Error(
      ERROR_MESSAGES.EACH_UPLOAD_PURPOSE_MUST_USE_A_SEPARATE_ORACLE_BUCKET,
    );
  }
  return createStorageProvider(destination, provider);
}
