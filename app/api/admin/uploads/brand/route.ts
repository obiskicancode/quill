import crypto from 'node:crypto';
import sharp from 'sharp';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { MAX_PHOTO_MB } from '@/constants/images';
import { guardAdminApi } from '@/lib/auth/guards';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { validateImageMagicBytes } from '@/lib/images/processor';
import { uploadPublicAsset } from '@/lib/storage/assets';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const scope = new URL(request.url).searchParams.get('scope');
  const isContentUpload = scope === 'page' || scope === 'content';
  const guard = await guardAdminApi(request, {
    permission: isContentUpload ? 'content.manage' : 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const formData = await request.formData().catch(() => null);
  if (!formData)
    return apiFail(400, ERROR_MESSAGES.INVALID_MULTIPART_UPLOAD, undefined, {
      noCache: true,
    });
  const file = formData.get('file');
  const assetType = isContentUpload
    ? scope
    : (formData.get('assetType') as string) || 'logo';

  if (!isContentUpload && !['logo', 'favicon', 'hero'].includes(assetType))
    return apiFail(400, ERROR_MESSAGES.INVALID_BRAND_ASSET_TYPE, undefined, {
      noCache: true,
    });

  if (!(file instanceof File)) {
    return apiFail(400, ERROR_MESSAGES.IMAGE_FILE_REQUIRED, undefined, {
      noCache: true,
    });
  }

  const maxFileMb =
    scope === 'content'
      ? MAX_PHOTO_MB
      : assetType === 'hero' || isContentUpload
        ? 5
        : 2;
  if (!file.size)
    return apiFail(400, ERROR_MESSAGES.IMAGE_EMPTY, undefined, {
      noCache: true,
    });
  if (file.size > maxFileMb * 1024 * 1024)
    return apiFail(400, ERROR_MESSAGES.IMAGE_TOO_LARGE(maxFileMb), undefined, {
      noCache: true,
    });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Validate magic bytes (JPEG, PNG, WebP only. Never SVG)
  const magicCheck = validateImageMagicBytes(buffer);
  if (!magicCheck.valid) {
    return apiFail(
      400,
      magicCheck.error || ERROR_MESSAGES.IMAGE_FORMAT_UNSUPPORTED,
      undefined,
      { noCache: true },
    );
  }

  const metadata = await sharp(buffer)
    .metadata()
    .catch(() => null);
  if (!metadata)
    return apiFail(400, ERROR_MESSAGES.IMAGE_INVALID, undefined, {
      noCache: true,
    });
  if (!metadata.width || !metadata.height) {
    return apiFail(400, ERROR_MESSAGES.IMAGE_DIMENSIONS_UNREADABLE, undefined, {
      noCache: true,
    });
  }

  if (assetType === 'favicon') {
    if (
      metadata.width < 512 ||
      metadata.height < 512 ||
      metadata.width !== metadata.height
    ) {
      return apiFail(400, ERROR_MESSAGES.FAVICON_DIMENSIONS, undefined, {
        noCache: true,
      });
    }
  } else if (assetType === 'logo') {
    if (metadata.width < 120 || metadata.height < 40) {
      return apiFail(400, ERROR_MESSAGES.LOGO_DIMENSIONS, undefined, {
        noCache: true,
      });
    }
  } else if (assetType === 'hero') {
    if (metadata.width < 1200 || metadata.height < 600) {
      return apiFail(400, ERROR_MESSAGES.HERO_DIMENSIONS, undefined, {
        noCache: true,
      });
    }
  }

  const randomHash = crypto.randomBytes(12).toString('hex');
  const filename = `${assetType}-${randomHash}.${assetType === 'favicon' ? 'png' : 'webp'}`;

  const normalized = sharp(buffer).rotate();
  if (isContentUpload)
    normalized.resize(1920, 1440, {
      fit: 'inside',
      withoutEnlargement: true,
    });
  const output = await (
    assetType === 'favicon'
      ? normalized.png()
      : normalized.webp({ quality: 85 })
  )
    .toBuffer({ resolveWithObject: true })
    .catch(() => null);
  if (!output)
    return apiFail(400, ERROR_MESSAGES.IMAGE_INVALID, undefined, {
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
