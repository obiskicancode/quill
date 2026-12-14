import { randomBytes, randomUUID } from 'node:crypto';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from '@/constants/images';

import {
  InvalidImageError,
  processRoomImage,
  saveProcessedImage,
} from './processor';

export async function readPhotoEdit(request: Request): Promise<{
  payload: unknown;
  file?: File;
}> {
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) {
    return { payload: await request.json().catch(() => null) };
  }

  const data = await request.formData().catch(() => null);
  const file = data?.get('file');
  const metadata = data?.get('metadata');
  if (!(file instanceof File) || typeof metadata !== 'string') {
    return { payload: null };
  }

  try {
    return { payload: JSON.parse(metadata), file };
  } catch {
    return { payload: null };
  }
}

export async function storeReplacementPhoto(file: File, roomTypeId?: string) {
  if (!file.size) throw new InvalidImageError(ERROR_MESSAGES.IMAGE_EMPTY);
  if (file.size > MAX_PHOTO_BYTES) {
    throw new InvalidImageError(ERROR_MESSAGES.IMAGE_TOO_LARGE(MAX_PHOTO_MB));
  }

  const processed = await processRoomImage(
    Buffer.from(await file.arrayBuffer()),
  );
  const urls = await saveProcessedImage({
    directory: roomTypeId ? 'rooms' : 'gallery',
    filenameBase: roomTypeId
      ? `${roomTypeId}-${randomBytes(6).toString('hex')}`
      : `gallery-${randomUUID()}`,
    processed,
  });

  return {
    ...urls,
    width: processed.width,
    height: processed.height,
    blurDataUrl: processed.blurDataUrl,
    storageKey: null,
  };
}
