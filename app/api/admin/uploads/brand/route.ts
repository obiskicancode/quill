import crypto from 'node:crypto';
import sharp from 'sharp';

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
    return apiFail(400, 'Invalid multipart upload', undefined, {
      noCache: true,
    });
  const file = formData.get('file');
  const assetType = (formData.get('assetType') as string) || 'logo'; // 'logo' | 'favicon' | 'hero'

  if (!['logo', 'favicon', 'hero'].includes(assetType))
    return apiFail(400, 'Invalid brand asset type', undefined, {
      noCache: true,
    });

  if (!(file instanceof File)) {
    return apiFail(400, 'No file uploaded', undefined, { noCache: true });
  }

  const maxFileBytes = assetType === 'hero' ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if (!file.size || file.size > maxFileBytes)
    return apiFail(400, 'Image exceeds the permitted size.', undefined, {
      noCache: true,
    });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Validate magic bytes (JPEG, PNG, WebP only. Never SVG)
  const magicCheck = validateImageMagicBytes(buffer);
  if (!magicCheck.valid) {
    return apiFail(
      400,
      magicCheck.error ||
        'Only PNG, JPEG, and WebP images are allowed. SVGs are not accepted.',
      undefined,
      { noCache: true },
    );
  }

  // Size limit check
  const maxBytes = assetType === 'hero' ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if (buffer.length > maxBytes) {
    return apiFail(
      400,
      `File exceeds size limit of ${Math.round(maxBytes / (1024 * 1024))} MB`,
      undefined,
      { noCache: true },
    );
  }

  const metadata = await sharp(buffer)
    .metadata()
    .catch(() => null);
  if (!metadata)
    return apiFail(400, 'Invalid or corrupted image', undefined, {
      noCache: true,
    });
  if (!metadata.width || !metadata.height) {
    return apiFail(400, 'Unable to read image dimensions', undefined, {
      noCache: true,
    });
  }

  // Dimension requirements
  if (assetType === 'favicon') {
    if (
      metadata.width < 512 ||
      metadata.height < 512 ||
      metadata.width !== metadata.height
    ) {
      return apiFail(
        400,
        'Favicon must be a square PNG image of at least 512x512 pixels.',
        undefined,
        { noCache: true },
      );
    }
  } else if (assetType === 'logo') {
    if (metadata.width < 120 || metadata.height < 40) {
      return apiFail(
        400,
        'Logo must be at least 120px wide and 40px high.',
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
        'Hero image must be at least 1200px wide and 600px high.',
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
    return apiFail(400, 'Invalid or corrupted image', undefined, {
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
    return apiFail(503, 'Brand upload storage is unavailable.', undefined, {
      noCache: true,
    });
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
