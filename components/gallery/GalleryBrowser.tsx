'use client';

import { motion } from 'framer-motion';
import { Expand } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';

import { GALLERY_CATEGORIES } from '@/constants/content';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useUrlQuery } from '@/hooks/use-url-query';
import { parseGalleryView } from '@/lib/content/gallery-query';
import type {
  GalleryCategory,
  GalleryImageRecord,
} from '@/types/content.types';

import { HoverZoom } from '../motion/HoverZoom';
import { EASE_OUT, spring } from '../motion/variants';
import { Lightbox } from '../room-detail/Lightbox';
import { Button } from '../ui/button';
import { Photo } from '../ui/Photo';

const PAGE_SIZE = 24;
const labels: Record<GalleryCategory | 'all', string> = {
  all: 'All',
  rooms: 'Rooms',
  facilities: 'Facilities',
  exterior: 'Exterior',
  dining: 'Dining',
  events: 'Events',
  surroundings: 'Surroundings',
};

interface GalleryBrowserProps {
  images: GalleryImageRecord[];
  roomTypes: { id: string; name: string }[];
}

/** Filter chip with a shared pill that slides between the active options. */
function Chip({
  active,
  onClick,
  pillId,
  children,
}: {
  active: boolean;
  onClick: () => void;
  pillId: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const showPill = active && !reduced;
  return (
    <Button
      variant={active ? 'primary' : 'secondary'}
      size="sm"
      aria-pressed={active}
      onClick={onClick}
      className="relative rounded-full"
    >
      {showPill && (
        <motion.span
          layoutId={pillId}
          className="absolute inset-0 rounded-full bg-primary"
          transition={spring}
        />
      )}
      {active && reduced && (
        <span className="absolute inset-0 rounded-full bg-primary" />
      )}
      <span className="relative">{children}</span>
    </Button>
  );
}

/**
 * Category tabs (only those with photos), a room-type filter under Rooms, a masonry grid with each photo's ratio reserved,
 * "Load more" (24 at a time, no infinite scroll) and a lightbox. The category, room and open photo live in the URL.
 */
export function GalleryBrowser({ images, roomTypes }: GalleryBrowserProps) {
  const { params, updateQuery } = useUrlQuery();
  const { category, room, imageId, page } = parseGalleryView(
    new URLSearchParams(params.toString()),
    images,
  );
  const [triggerEl, setTriggerEl] = useState<HTMLElement | null>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();

  const categories = useMemo(
    () =>
      GALLERY_CATEGORIES.filter((c) => images.some((i) => i.category === c)),
    [images],
  );
  const roomOptions = useMemo(
    () =>
      roomTypes.filter((r) =>
        images.some((i) => i.category === 'rooms' && i.roomTypeId === r.id),
      ),
    [images, roomTypes],
  );
  const filtered = useMemo(
    () =>
      images.filter(
        (i) =>
          (category === 'all' || i.category === category) &&
          (category !== 'rooms' || !room || i.roomTypeId === room),
      ),
    [images, category, room],
  );

  const index = imageId
    ? filtered.findIndex((image) => image.id === imageId)
    : -1;
  const lightboxOpen = index >= 0;
  const visible = Math.min(
    filtered.length,
    Math.max(page * PAGE_SIZE, Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE),
  );

  function pick(next: GalleryCategory | 'all') {
    updateQuery({
      category: next === 'all' ? null : next,
      room: null,
      page: null,
      image: null,
    });
  }

  function pickRoom(id: string | null) {
    updateQuery({ room: id, page: null, image: null });
  }

  function loadMore() {
    const firstNew = visible;
    updateQuery({ page: Math.floor(visible / PAGE_SIZE) + 1 });
    // Keep keyboard focus where the new photos start, so the footer is never the next stop.
    window.setTimeout(
      () =>
        gridRef.current
          ?.querySelector<HTMLElement>(`[data-index="${firstNew}"] button`)
          ?.focus(),
      0,
    );
  }

  const shown = filtered.slice(0, visible);
  const remaining = filtered.length - shown.length;

  return (
    <div>
      <nav aria-label="Gallery categories">
        <ul className="flex flex-wrap gap-2">
          {(['all', ...categories] as (GalleryCategory | 'all')[]).map((c) => (
            <li key={c}>
              <Chip
                active={category === c}
                onClick={() => pick(c)}
                pillId="gallery-category-pill"
              >
                {labels[c]}
              </Chip>
            </li>
          ))}
        </ul>
      </nav>

      {category === 'rooms' && roomOptions.length > 1 && (
        <nav aria-label="Filter by room type" className="mt-4">
          <ul className="flex flex-wrap gap-2">
            <li>
              <Chip
                active={room === null}
                onClick={() => pickRoom(null)}
                pillId="gallery-room-pill"
              >
                All rooms
              </Chip>
            </li>
            {roomOptions.map((r) => (
              <li key={r.id}>
                <Chip
                  active={room === r.id}
                  onClick={() => pickRoom(r.id)}
                  pillId="gallery-room-pill"
                >
                  {r.name}
                </Chip>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <p
        role="status"
        aria-live="polite"
        className="mt-6 text-small text-muted-foreground"
      >
        Showing {shown.length} of {filtered.length}{' '}
        {filtered.length === 1 ? 'photo' : 'photos'}
        {category !== 'all' ? ` in ${labels[category]}` : ''}.
      </p>

      {/* Keyed on the active filters: a new selection fades the grid back in while the tiles reveal in view. */}
      <motion.div
        key={`${category}|${room}`}
        initial={reduced ? false : { opacity: 0 }}
        animate={reduced ? undefined : { opacity: 1 }}
        transition={{ duration: 0.4, ease: EASE_OUT }}
      >
        <ul
          ref={gridRef}
          className="mt-4 columns-2 gap-3 md:columns-3 md:gap-4 lg:columns-4"
        >
          {shown.map((img, i) => (
            <motion.li
              key={img.id}
              data-index={i}
              className="mb-3 break-inside-avoid md:mb-4"
              initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
              whileInView={reduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, margin: '-6% 0px -6% 0px' }}
              transition={{
                duration: 0.55,
                ease: EASE_OUT,
                delay: Math.min(i % PAGE_SIZE, 8) * 0.035,
              }}
            >
              <Button
                variant="ghost"
                aria-label={`Open photo: ${img.altText}`}
                onClick={(e) => {
                  setTriggerEl(e.currentTarget);
                  updateQuery({ image: img.id });
                }}
                className="group/media block h-auto w-full overflow-hidden rounded-card p-0 hover:bg-transparent"
              >
                <HoverZoom
                  className="rounded-card"
                  caption={img.caption}
                  affordance={
                    <span className="grid size-9 place-items-center rounded-full bg-ink/60 backdrop-blur">
                      <Expand className="size-4" aria-hidden />
                    </span>
                  }
                >
                  <div style={{ aspectRatio: `${img.width} / ${img.height}` }}>
                    <Photo
                      src={img.thumbnailUrl}
                      alt={img.altText}
                      sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                      eager={i < 4}
                      blurDataURL={img.blurDataURL}
                      placeholderColor={img.color}
                      className="h-full w-full"
                    />
                  </div>
                </HoverZoom>
              </Button>
            </motion.li>
          ))}
        </ul>
      </motion.div>

      {remaining > 0 && (
        <div className="mt-10 flex justify-center">
          <Button variant="secondary" size="lg" onClick={loadMore}>
            Load more ({remaining} more)
          </Button>
        </div>
      )}

      <Lightbox
        roomName="Gallery"
        images={filtered.map((i) => ({
          src: i.url,
          alt: i.altText,
          caption: i.caption,
        }))}
        open={lightboxOpen}
        startIndex={Math.max(0, index)}
        index={Math.max(0, index)}
        counter="of"
        preloadNext
        returnFocusTo={triggerEl}
        onIndexChange={(next) => {
          if (lightboxOpen)
            updateQuery(
              { image: filtered[next]?.id ?? null },
              { history: 'replace' },
            );
        }}
        onClose={() => updateQuery({ image: null })}
      />
    </div>
  );
}
