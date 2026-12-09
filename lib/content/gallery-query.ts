import { GALLERY_CATEGORIES } from '@/constants/content';
import { queryInteger } from '@/lib/url-query';
import type {
  GalleryCategory,
  GalleryImageRecord,
} from '@/types/content.types';

export function parseGalleryView(
  params: URLSearchParams,
  images: GalleryImageRecord[],
) {
  const requested = params.get('category');
  let category: GalleryCategory | 'all' =
    GALLERY_CATEGORIES.find((value) => value === requested) ?? 'all';
  if (
    category !== 'all' &&
    !images.some((image) => image.category === category)
  )
    category = 'all';
  let room =
    category === 'rooms' &&
    images.some(
      (image) =>
        image.category === 'rooms' && image.roomTypeId === params.get('room'),
    )
      ? params.get('room')
      : null;
  const target = images.find((image) => image.id === params.get('image'));
  if (
    target &&
    ((category !== 'all' && target.category !== category) ||
      (room && target.roomTypeId !== room))
  ) {
    category = 'all';
    room = null;
  }
  return {
    category,
    room,
    imageId: target?.id ?? null,
    page: queryInteger(params, 'page', 1),
  };
}
