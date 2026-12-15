'use client';

import Image from 'next/image';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { RoomGalleryImage } from '@/types/rooms.types';

interface LightboxProps {
  roomName: string;
  images: (RoomGalleryImage & { previewSrc?: string })[];
  open: boolean;
  startIndex: number;
  index?: number;
  onClose: () => void;
  /** The button that opened the viewer. Focus goes back to it on close. */
  returnFocusTo: HTMLElement | null;
  /** Called whenever the visible photo changes (the gallery keeps ?image= in step). */
  onIndexChange?: (index: number) => void;
  /** "slash" shows 4 / 24; "of" shows 4 of 24. */
  counter?: 'slash' | 'of';
}

/**
 * Full-screen photo viewer composed with Dialog for modal focus and dismissal.
 * Swipe (scroll-snap), arrow keys and buttons move between photos. Never auto-advances.
 */
export function Lightbox({
  roomName,
  images,
  open,
  startIndex,
  index: controlledIndex,
  onClose,
  returnFocusTo,
  onIndexChange,
  counter = 'slash',
}: LightboxProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [settledIndex, setSettledIndex] = useState(startIndex);
  const [nearbyIndex, setNearbyIndex] = useState(startIndex);
  const settledRef = useRef(startIndex);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = images.length;
  const requestedIndex = controlledIndex ?? startIndex;

  const nearestIndex = useCallback(
    (track: HTMLDivElement) =>
      Math.max(
        0,
        Math.min(count - 1, Math.round(track.scrollLeft / track.clientWidth)),
      ),
    [count],
  );

  // Opening a photo or following a URL change positions the track. A URL
  // update from this track's own settled swipe must never reposition it.
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!open || !track || !track.clientWidth) return;
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    settledRef.current = requestedIndex;
    setSettledIndex(requestedIndex);
    setNearbyIndex(requestedIndex);
    if (Math.abs(track.scrollLeft - requestedIndex * track.clientWidth) > 1) {
      track.scrollTo({
        left: requestedIndex * track.clientWidth,
        behavior: 'auto',
      });
    }
  }, [open, requestedIndex]);

  const settle = useCallback(() => {
    const track = trackRef.current;
    if (!track?.clientWidth) return;
    const next = nearestIndex(track);
    setNearbyIndex(next);
    if (settledRef.current === next) return;
    settledRef.current = next;
    setSettledIndex(next);
    onIndexChange?.(next);
  }, [nearestIndex, onIndexChange]);

  useEffect(() => {
    const track = trackRef.current;
    if (!open || !track) return;
    track.addEventListener('scrollend', settle);
    return () => {
      track.removeEventListener('scrollend', settle);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [open, settle]);

  const goTo = useCallback(
    (next: number) => {
      const track = trackRef.current;
      if (!track) return;
      const target = Math.max(0, Math.min(count - 1, next));
      const reduce = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      track.scrollTo({
        left: target * track.clientWidth,
        behavior: reduce ? 'auto' : 'smooth',
      });
    },
    [count],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        surface="bare"
        showCloseButton={false}
        finalFocus={() => returnFocusTo}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            goTo(settledIndex + (e.key === 'ArrowLeft' ? -1 : 1));
          }
        }}
        className="on-dark h-dvh max-h-none w-screen max-w-none bg-ink p-0 text-white sm:max-w-none"
      >
        {open && (
          <div className="flex h-full animate-overlay-zoom flex-col">
            <div className="flex items-center justify-between px-4 py-2 md:px-6">
              <DialogTitle className="sr-only">{roomName} photos</DialogTitle>
              <p aria-live="polite" className="text-small tabular-nums">
                {counter === 'of'
                  ? `${settledIndex + 1} of ${count}`
                  : `${settledIndex + 1} / ${count}`}
              </p>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close photo viewer"
                onClick={onClose}
                className="rounded-full text-white hover:bg-white/15 hover:text-white"
              >
                <X className="size-6" aria-hidden />
              </Button>
            </div>

            <div className="relative min-h-0 flex-1">
              <div
                ref={trackRef}
                onScroll={(event) => {
                  const track = event.currentTarget;
                  if (!track.clientWidth) return;
                  setNearbyIndex(nearestIndex(track));
                  if (!('onscrollend' in track)) {
                    if (timer.current !== null) clearTimeout(timer.current);
                    timer.current = setTimeout(settle, 160);
                  }
                }}
                data-slot="photo-viewer-track"
                className="scrollbar-hidden flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
              >
                {images.map((img, i) => (
                  <figure
                    key={img.src}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${i + 1} of ${count}`}
                    className="flex h-full w-full shrink-0 snap-center snap-always flex-col"
                  >
                    <div className="relative min-h-0 flex-1">
                      {Math.abs(i - nearbyIndex) <= 1 && (
                        <>
                          {img.previewSrc && img.previewSrc !== img.src && (
                            <Image
                              src={img.previewSrc}
                              alt=""
                              aria-hidden
                              fill
                              sizes="50vw"
                              loading="eager"
                              draggable={false}
                              className="pointer-events-none object-contain"
                            />
                          )}
                          <Image
                            src={img.src}
                            alt={img.alt}
                            fill
                            sizes="100vw"
                            loading="eager"
                            draggable={false}
                            className="pointer-events-none object-contain"
                          />
                        </>
                      )}
                    </div>
                    <figcaption className="min-h-14 px-5 py-3 text-center text-small text-white/90">
                      {img.caption}
                    </figcaption>
                  </figure>
                ))}
              </div>
              {count > 1 && (
                <div className="pointer-events-none absolute inset-x-3 top-1/2 z-10 hidden -translate-y-1/2 justify-between md:flex">
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label="Previous photo"
                    disabled={settledIndex === 0}
                    onClick={() => goTo(settledIndex - 1)}
                    className="pointer-events-auto size-12 rounded-full bg-ink/70 text-white hover:bg-ink hover:text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="size-6" aria-hidden />
                  </Button>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label="Next photo"
                    disabled={settledIndex === count - 1}
                    onClick={() => goTo(settledIndex + 1)}
                    className="pointer-events-auto size-12 rounded-full bg-ink/70 text-white hover:bg-ink hover:text-white disabled:opacity-30"
                  >
                    <ChevronRight className="size-6" aria-hidden />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
