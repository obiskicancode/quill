import { getGalleryImages } from '@/lib/content/data';
import { getRoomTypeOptions } from '@/lib/db/queries/content-data';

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
          <div className="mt-12 flex justify-center">
            <ButtonLink href="/rooms" size="lg">
              See rooms and book
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
