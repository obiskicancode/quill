import { getGalleryImages, getRoomTypeOptions } from '@/lib/content/data';

import { Reveal } from '../motion/Reveal';
import { EmptyState } from '../rooms/EmptyState';
import { ButtonLink } from '../ui/button';
import { GalleryBrowser } from './GalleryBrowser';

export async function GallerySection() {
  const images = await getGalleryImages();

  if (images.length === 0) {
    return (
      <section aria-labelledby="gallery-empty" className="section-y">
        <div className="container-page">
          <h2 id="gallery-empty" className="sr-only">
            Photos
          </h2>
          <EmptyState
            title="Our photos are on the way"
            text="We are putting the gallery together. In the meantime, see our rooms or message us and we will send pictures."
            action={<ButtonLink href="/rooms">See our rooms</ButtonLink>}
          />
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="gallery-title"
      className="section-y pt-8 md:pt-10"
    >
      <div className="container-page">
        <h2 id="gallery-title" className="sr-only">
          Photo gallery
        </h2>
        <GalleryBrowser
          images={images}
          roomTypes={await getRoomTypeOptions()}
        />
        <Reveal>
          <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-card bg-card p-8 shadow-raised md:flex-row md:items-center">
            <div className="max-w-xl">
              <h3 className="font-display text-h3">Like what you see?</h3>
              <p className="mt-2 text-ink/85">
                Look at the rooms in detail, then book direct.
              </p>
            </div>
            <div className="flex flex-col flex-wrap gap-3 sm:flex-row">
              <ButtonLink href="/rooms" size="lg">
                See rooms and book
              </ButtonLink>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
