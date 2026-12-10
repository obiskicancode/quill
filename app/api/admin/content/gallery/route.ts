import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { NewGalleryImage } from '@/db/types';
import { guardAdminApi } from '@/lib/auth/guards';
import { getAdminGalleryPage } from '@/lib/db/repositories/content.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { GalleryCategoryEnum } from '@/schemas/content-admin.schema';
import {
  MAX_GALLERY_IMAGES,
  type GalleryAdminItem,
} from '@/types/content-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await guardAdminApi(request, { permission: 'content.manage' });
  if (!guard.ok) return guard.response;

  const url = request.nextUrl;
  const category = url.searchParams.get('category');
  const roomTypeId = url.searchParams.get('roomTypeId');
  const facilityId = url.searchParams.get('facilityId');
  const status = url.searchParams.get('status'); // 'published' | 'draft' | 'all'
  const search = url.searchParams.get('search');
  const page = Number(url.searchParams.get('page') || '1');
  if (!Number.isSafeInteger(page) || page < 1)
    return apiFail(422, ERROR_MESSAGES.INVALID_GALLERY_PAGE);
  const limit = Math.min(
    100,
    Math.max(1, parseInt(url.searchParams.get('limit') || '30', 10)),
  );
  if (!Number.isSafeInteger(limit))
    return apiFail(422, ERROR_MESSAGES.INVALID_GALLERY_LIMIT);
  let parsedCategory: NewGalleryImage['category'] | undefined;
  if (category && category !== 'all') {
    const parsed = GalleryCategoryEnum.safeParse(category);
    if (!parsed.success)
      return apiFail(422, ERROR_MESSAGES.INVALID_GALLERY_CATEGORY);
    parsedCategory = parsed.data;
  }
  if (status && !['published', 'draft', 'all'].includes(status))
    return apiFail(422, ERROR_MESSAGES.INVALID_GALLERY_STATUS);

  const { rows, totalFiltered, overallTotal, ogUrls, coverUrls } =
    await getAdminGalleryPage({
      category: parsedCategory,
      roomTypeId: roomTypeId && roomTypeId !== 'all' ? roomTypeId : undefined,
      facilityId: facilityId && facilityId !== 'all' ? facilityId : undefined,
      status:
        status === 'all'
          ? undefined
          : (status as 'published' | 'draft' | undefined),
      search: search ?? undefined,
      page,
      limit,
    });

  const items: GalleryAdminItem[] = rows.map(
    ({ image, roomName, facilityName }) => ({
      id: image.id,
      category: image.category,
      title: image.title,
      altText: image.altText,
      imageUrl: image.imageUrl,
      thumbnailUrl: image.thumbnailUrl,
      caption: image.caption,
      roomTypeId: image.roomTypeId,
      roomTypeName: roomName,
      facilityId: image.facilityId,
      facilityName: facilityName,
      width: image.width,
      height: image.height,
      blurDataUrl: image.blurDataUrl,
      isActive: image.isActive,
      sortOrder: image.sortOrder,
      isOgImage: ogUrls.has(image.imageUrl),
      isRoomCover: coverUrls.has(image.imageUrl),
      updatedAt: new Date(image.updatedAt).toISOString(),
    }),
  );

  const totalCount = totalFiltered;
  const overallCount = overallTotal;

  return apiOk(
    {
      items,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limit) || 1,
      },
      stats: {
        overallTotal: overallCount,
        maxImages: MAX_GALLERY_IMAGES,
        limitReached: overallCount >= MAX_GALLERY_IMAGES,
      },
    },
    {
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
