/**
 * Room-image validation and processing. Uploads are checked by magic bytes and
 * dimensions, then normalized to WebP with a thumbnail and blur placeholder.
 */

import sharp from 'sharp';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { publicAssetStorage, uploadPublicAsset } from '@/lib/storage/assets';

/** Maximum accepted upload size in bytes. */
export const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
/** Minimum accepted image width in pixels. */
export const MIN_IMAGE_WIDTH = 800;
/** Minimum accepted image height in pixels. */
export const MIN_IMAGE_HEIGHT = 600;

/** The normalized WebP outputs produced from one uploaded image. */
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
  if (!buffer || buffer.length < 12) {
    return { valid: false, error: ERROR_MESSAGES.IMAGE_TOO_SMALL };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer.subarray(4, 8).equals(Buffer.from([13, 10, 26, 10]))
  ) {
    return { valid: true, mimeType: 'image/png' };
  }

  // WebP: RIFF (bytes 0-3) and WEBP (bytes 8-11)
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
  if (buffer.length > MAX_IMAGE_FILE_SIZE) {
    throw new Error(ERROR_MESSAGES.IMAGE_TOO_LARGE);
  }

  const magicCheck = validateImageMagicBytes(buffer);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || ERROR_MESSAGES.IMAGE_INVALID);
  }

  const image = sharp(buffer);
  const metadata = await image.metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error(ERROR_MESSAGES.IMAGE_DIMENSIONS_UNREADABLE);
  }

  if (metadata.width < MIN_IMAGE_WIDTH || metadata.height < MIN_IMAGE_HEIGHT) {
    throw new Error(
      ERROR_MESSAGES.IMAGE_DIMENSIONS_BELOW_MIN(
        metadata.width,
        metadata.height,
        MIN_IMAGE_WIDTH,
        MIN_IMAGE_HEIGHT,
      ),
    );
  }

  // Full WebP (Max 1920x1080 inside, strip EXIF metadata)
  const fullSharp = sharp(buffer)
    .rotate() // Auto-orient based on EXIF before stripping
    .resize({
      width: 1920,
      height: 1080,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 });

  const fullBuffer = await fullSharp.toBuffer();
  const fullMeta = await sharp(fullBuffer).metadata();

  // Thumbnail WebP (400x300 cover)
  const thumbBuffer = await sharp(buffer)
    .rotate()
    .resize(400, 300, { fit: 'cover' })
    .webp({ quality: 75 })
    .toBuffer();

  // Blur data URL (16x10 low-res WebP base64)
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
    await Promise.allSettled(
      keys.map((key) => publicAssetStorage(directory).deleteObject(key)),
    );
    throw error;
  }
}
