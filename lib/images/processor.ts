/**
 * Room-image validation and processing. Uploads are checked by magic bytes and
 * dimensions, then normalized to WebP with a thumbnail and blur placeholder.
 */

import sharp from 'sharp';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from '@/constants/images';
import {
  publicAssetStorage,
  queueFailedPublicUploads,
  uploadPublicAsset,
} from '@/lib/storage/assets';

export const MIN_IMAGE_WIDTH = 800;
export const MIN_IMAGE_HEIGHT = 600;

export class InvalidImageError extends Error {}

export interface ProcessedRoomImage {
  fullBuffer: Buffer;
  thumbBuffer: Buffer;
  blurDataUrl: string;
  width: number;
  height: number;
  format: 'webp';
  sizeBytes: number;
}

/**
 * Validates image buffer magic bytes against JPEG, PNG, and WebP signatures.
 */
export function validateImageMagicBytes(buffer: Buffer): {
  valid: boolean;
  mimeType?: string;
  error?: string;
} {
  if (!buffer?.length) {
    return { valid: false, error: ERROR_MESSAGES.IMAGE_EMPTY };
  }
  if (buffer.length < 12) {
    return { valid: false, error: ERROR_MESSAGES.IMAGE_INVALID };
  }

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg' };
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer.subarray(4, 8).equals(Buffer.from([13, 10, 26, 10]))
  ) {
    return { valid: true, mimeType: 'image/png' };
  }

  const isRiff =
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46;
  const isWebp =
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50;

  if (isRiff && isWebp) {
    return { valid: true, mimeType: 'image/webp' };
  }

  return {
    valid: false,
    error: ERROR_MESSAGES.IMAGE_FORMAT_UNSUPPORTED,
  };
}

/**
 * Strips metadata, resizes, converts to WebP, and generates thumbnail and blur data URL.
 */
export async function processRoomImage(
  buffer: Buffer,
): Promise<ProcessedRoomImage> {
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new InvalidImageError(ERROR_MESSAGES.IMAGE_TOO_LARGE(MAX_PHOTO_MB));
  }

  const magicCheck = validateImageMagicBytes(buffer);
  if (!magicCheck.valid) {
    throw new InvalidImageError(
      magicCheck.error || ERROR_MESSAGES.IMAGE_INVALID,
    );
  }

  const metadata = await sharp(buffer)
    .metadata()
    .catch((cause: unknown) => {
      throw new InvalidImageError(ERROR_MESSAGES.IMAGE_INVALID, { cause });
    });

  if (!metadata.width || !metadata.height) {
    throw new InvalidImageError(ERROR_MESSAGES.IMAGE_DIMENSIONS_UNREADABLE);
  }

  if (metadata.width < MIN_IMAGE_WIDTH || metadata.height < MIN_IMAGE_HEIGHT) {
    throw new InvalidImageError(
      ERROR_MESSAGES.IMAGE_DIMENSIONS_BELOW_MIN(
        metadata.width,
        metadata.height,
        MIN_IMAGE_WIDTH,
        MIN_IMAGE_HEIGHT,
      ),
    );
  }

  const fullSharp = sharp(buffer)
    .rotate() // Auto-orient based on EXIF before stripping
    .resize({
      width: 1920,
      height: 1080,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 });

  const fullBuffer = await fullSharp.toBuffer().catch((cause: unknown) => {
    throw new InvalidImageError(ERROR_MESSAGES.IMAGE_INVALID, { cause });
  });
  const fullMeta = await sharp(fullBuffer).metadata();

  // Thumbnail WebP (400x300 cover)
  const thumbBuffer = await sharp(buffer)
    .rotate()
    .resize(400, 300, { fit: 'cover' })
    .webp({ quality: 75 })
    .toBuffer();

  const blurBuffer = await sharp(buffer)
    .rotate()
    .resize(16, 10, { fit: 'cover' })
    .webp({ quality: 20 })
    .toBuffer();

  const blurDataUrl = `data:image/webp;base64,${blurBuffer.toString('base64')}`;

  return {
    fullBuffer,
    thumbBuffer,
    blurDataUrl,
    width: fullMeta.width || metadata.width,
    height: fullMeta.height || metadata.height,
    format: 'webp',
    sizeBytes: fullBuffer.length,
  };
}

/** Saves normalized images through the configured public storage adapter. */
export async function saveProcessedImage(params: {
  filenameBase: string;
  processed: ProcessedRoomImage;
  directory?: 'rooms' | 'gallery';
}): Promise<{ imageUrl: string; thumbnailUrl: string }> {
  const { filenameBase, processed, directory = 'rooms' } = params;
  const keys = [
    `${directory}/${filenameBase}.webp`,
    `${directory}/${filenameBase}-thumb.webp`,
  ];
  try {
    const imageUrl = await uploadPublicAsset(
      directory,
      keys[0],
      processed.fullBuffer,
      'image/webp',
    );
    const thumbnailUrl = await uploadPublicAsset(
      directory,
      keys[1],
      processed.thumbBuffer,
      'image/webp',
    );
    return { imageUrl, thumbnailUrl };
  } catch (error) {
    await Promise.resolve()
      .then(() => {
        const storage = publicAssetStorage(directory);
        return queueFailedPublicUploads(
          keys.map((key) => storage.publicUrl(key)),
        );
      })
      .catch(() => undefined);
    throw error;
  }
}
