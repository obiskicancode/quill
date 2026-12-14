import type { Metadata } from 'next';

import { Amenities } from '@/components/Amenities';
import { PageNotPublished } from '@/components/content/PageNotPublished';
import { RichText } from '@/components/content/RichText';
import { Section } from '@/components/content/Section';
import { SectionSkeleton } from '@/components/content/Skeletons';
import { CtaBand } from '@/components/CtaBand';
import { GalleryGrid } from '@/components/GalleryGrid';
import { Hero } from '@/components/Hero';
import { FeaturedRooms } from '@/components/home/FeaturedRooms';
import { HomeSearch } from '@/components/home/HomeSearch';
import { Intro } from '@/components/home/Intro';
import { MapCard } from '@/components/MapCard';
import { TestimonialCarousel } from '@/components/TestimonialCarousel';
import { HOME_COPY } from '@/constants/home';
import {
  getFeaturedRooms,
  getGalleryPreview,
  getHomeTestimonials,
  getLandmarks,
  getPublicAmenities,
  getPublicSite,
  getPublishedSitePage,
} from '@/lib/content/data';
import {
  HomeStructuredContentSchema,
  type HomeStructuredContent,
} from '@/schemas/content-admin.schema';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedSitePage('home');
  if (!page) {
    return {
      title: 'Page not published',
      robots: { index: false, follow: false },
    };
  }

  const site = await getPublicSite();
  const title = page.metaTitle || page.title;
  const description = page.metaDescription || site.description;
  const image = page.ogImage ?? site.hero.image;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      locale: 'en_NG',
      images: image.src ? [{ url: image.src, alt: image.alt }] : [],
    },
  };
}

/**
 * Each block loads its own data below its own boundary, so a slow or failing
 * query costs one section instead of the whole homepage.
 */
async function RoomsSection({ content }: { content: HomeStructuredContent }) {
  return (
    <FeaturedRooms
      rooms={await getFeaturedRooms()}
      heading={content.roomsHeading ?? HOME_COPY.roomsHeading}
      intro={content.roomsIntro ?? HOME_COPY.roomsIntro}
      linkLabel={content.roomsLinkLabel ?? HOME_COPY.roomsLinkLabel}
    />
  );
}

async function AmenitiesSection({
  content,
}: {
  content: HomeStructuredContent;
}) {
  return (
    <Amenities
      amenities={await getPublicAmenities()}
      heading={content.amenitiesHeading ?? HOME_COPY.amenitiesHeading}
      linkLabel={content.amenitiesLinkLabel ?? HOME_COPY.amenitiesLinkLabel}
    />
  );
}

async function GalleryPreviewSection({
  content,
}: {
  content: HomeStructuredContent;
}) {
  const images = await getGalleryPreview();
  return (
    <GalleryGrid
      heading={content.galleryHeading ?? HOME_COPY.galleryHeading}
      linkLabel={content.galleryLinkLabel ?? HOME_COPY.galleryLinkLabel}
      images={images.map((image) => ({
        src: image.thumbnailUrl,
        alt: image.altText,
        href: `/gallery?image=${encodeURIComponent(image.id)}`,
        blurDataURL: image.blurDataURL,
        placeholderColor: image.color,
      }))}
    />
  );
}

async function TestimonialsSection({
  content,
}: {
  content: HomeStructuredContent;
}) {
  return (
    <TestimonialCarousel
      testimonials={await getHomeTestimonials()}
      heading={content.reviewsHeading ?? HOME_COPY.reviewsHeading}
    />
  );
}

async function FindUsSection({ content }: { content: HomeStructuredContent }) {
  return (
    <MapCard
      heading={content.locationHeading ?? HOME_COPY.locationHeading}
      landmarks={await getLandmarks(4)}
    />
  );
}

export default async function HomePage() {
  const page = await getPublishedSitePage('home');
  if (!page) {
    return <PageNotPublished showHomeLink={false} />;
  }
  const content: HomeStructuredContent =
    HomeStructuredContentSchema.safeParse(page.content).data ?? {};
  const hidden = new Set(content.hiddenSections);

  return (
    <>
      <Hero
        bookLabel={content.heroBookLabel ?? HOME_COPY.heroBookLabel}
        chatLabel={content.heroChatLabel ?? HOME_COPY.heroChatLabel}
      />
      {!hidden.has('search') && <HomeSearch />}
      {!hidden.has('intro') && (
        <Intro linkLabel={content.introLinkLabel ?? HOME_COPY.introLinkLabel} />
      )}
      {content.showBody && page.body.length > 0 && (
        <div className="container-page section-y">
          <RichText blocks={page.body} />
        </div>
      )}
      {!hidden.has('rooms') && (
        <Section
          label="the rooms"
          skeleton={
            <SectionSkeleton variant="cards" label="Loading the rooms" />
          }
        >
          <RoomsSection content={content} />
        </Section>
      )}
      {!hidden.has('amenities') && (
        <Section
          label="the amenities"
          skeleton={
            <SectionSkeleton variant="cards" label="Loading the amenities" />
          }
        >
          <AmenitiesSection content={content} />
        </Section>
      )}
      {!hidden.has('gallery') && (
        <Section
          label="the photos"
          skeleton={
            <SectionSkeleton variant="grid" label="Loading the photos" />
          }
        >
          <GalleryPreviewSection content={content} />
        </Section>
      )}
      {!hidden.has('reviews') && (
        <Section
          label="guest reviews"
          skeleton={
            <SectionSkeleton variant="strip" label="Loading guest reviews" />
          }
        >
          <TestimonialsSection content={content} />
        </Section>
      )}
      {!hidden.has('location') && (
        <Section
          label="the location"
          skeleton={
            <SectionSkeleton
              variant="text-image"
              label="Loading the location"
            />
          }
        >
          <FindUsSection content={content} />
        </Section>
      )}
      {!hidden.has('cta') && (
        <CtaBand chatLabel={content.ctaChatLabel ?? HOME_COPY.ctaChatLabel} />
      )}
    </>
  );
}
