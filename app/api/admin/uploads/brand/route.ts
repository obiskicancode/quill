import crypto from 'node:crypto';
import sharp from 'sharp';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { validateImageMagicBytes } from '@/lib/images/processor';
import { uploadPublicAsset } from '@/lib/storage/assets';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const formData = await request.formData().catch(() => null);
  if (!formData)
    return apiFail(400, ERROR_MESSAGES.INVALID_MULTIPART_UPLOAD, undefined, {
      noCache: true,
    });
  const file = formData.get('file');
  const assetType = (formData.get('assetType') as string) || 'logo'; // 'logo' | 'favicon' | 'hero'

  if (!['logo', 'favicon', 'hero'].includes(assetType))
    return apiFail(400, ERROR_MESSAGES.INVALID_BRAND_ASSET_TYPE, undefined, {
      noCache: true,
    });

  if (!(file instanceof File)) {
    return apiFail(400, ERROR_MESSAGES.NO_FILE_UPLOADED, undefined, {
      noCache: true,
    });
  }

  const maxFileBytes = assetType === 'hero' ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if (!file.size || file.size > maxFileBytes)
    return apiFail(
      400,
      ERROR_MESSAGES.IMAGE_EXCEEDS_THE_PERMITTED_SIZE,
      undefined,
      {
        noCache: true,
      },
    );

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Validate magic bytes (JPEG, PNG, WebP only. Never SVG)
  const magicCheck = validateImageMagicBytes(buffer);
  if (!magicCheck.valid) {
    return apiFail(
      400,
      magicCheck.error ||
        ERROR_MESSAGES.ONLY_PNG_JPEG_AND_WEBP_IMAGES_ARE_ALLOWED_SVGS_ARE_NOT_ACCEPTED,
      undefined,
      { noCache: true },
    );
  }

  const maxBytes = assetType === 'hero' ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if (buffer.length > maxBytes) {
    return apiFail(
      400,
      ERROR_MESSAGES.FILE_SIZE_LIMIT(Math.round(maxBytes / (1024 * 1024))),
      undefined,
      { noCache: true },
    );
  }

  const metadata = await sharp(buffer)
    .metadata()
    .catch(() => null);
  if (!metadata)
    return apiFail(400, ERROR_MESSAGES.INVALID_OR_CORRUPTED_IMAGE, undefined, {
      noCache: true,
    });
  if (!metadata.width || !metadata.height) {
    return apiFail(
      400,
      ERROR_MESSAGES.UNABLE_TO_READ_IMAGE_DIMENSIONS,
      undefined,
      {
        noCache: true,
      },
    );
  }

  if (assetType === 'favicon') {
    if (
      metadata.width < 512 ||
      metadata.height < 512 ||
      metadata.width !== metadata.height
    ) {
      return apiFail(
        400,
        ERROR_MESSAGES.FAVICON_MUST_BE_A_SQUARE_PNG_IMAGE_OF_AT_LEAST_512X512_PIXELS,
        undefined,
        { noCache: true },
      );
    }
  } else if (assetType === 'logo') {
    if (metadata.width < 120 || metadata.height < 40) {
      return apiFail(
        400,
        ERROR_MESSAGES.LOGO_MUST_BE_AT_LEAST_120PX_WIDE_AND_40PX_HIGH,
        undefined,
        {
          noCache: true,
        },
      );
    }
  } else if (assetType === 'hero') {
    if (metadata.width < 1200 || metadata.height < 600) {
      return apiFail(
        400,
        ERROR_MESSAGES.HERO_IMAGE_MUST_BE_AT_LEAST_1200PX_WIDE_AND_600PX_HIGH,
        undefined,
        {
          noCache: true,
        },
      );
    }
  }

  // Strip EXIF metadata, randomize filename
  const randomHash = crypto.randomBytes(12).toString('hex');
  const filename = `${assetType}-${randomHash}.${assetType === 'favicon' ? 'png' : 'webp'}`;

  const normalized = sharp(buffer).rotate();
  const output = await (
    assetType === 'favicon'
      ? normalized.png()
      : normalized.webp({ quality: 85 })
  )
    .toBuffer({ resolveWithObject: true })
    .catch(() => null);
  if (!output)
    return apiFail(400, ERROR_MESSAGES.INVALID_OR_CORRUPTED_IMAGE, undefined, {
      noCache: true,
    });
  let publicUrl: string;
  try {
    publicUrl = await uploadPublicAsset(
      'brand',
      `brand/${filename}`,
      output.data,
      assetType === 'favicon' ? 'image/png' : 'image/webp',
    );
  } catch {
    return apiFail(
      503,
      ERROR_MESSAGES.BRAND_UPLOAD_STORAGE_IS_UNAVAILABLE,
      undefined,
      {
        noCache: true,
      },
    );
  }

  return apiOk(
    {
      url: publicUrl,
      width: output.info.width,
      height: output.info.height,
    },
    { noCache: true },
  );
}
