import type { Metadata } from 'next';

import { JsonLd } from '@/components/content/JsonLd';
import { PageHero } from '@/components/content/PageHero';
import { PageNotPublished } from '@/components/content/PageNotPublished';
import { Section } from '@/components/content/Section';
import { SectionSkeleton } from '@/components/content/Skeletons';
import { CtaBand } from '@/components/CtaBand';
import { GallerySection } from '@/components/gallery/GallerySection';
import {
  getGalleryImages,
  getPublicSite,
  getPublishedSitePage,
} from '@/lib/content/data';
import { imageGalleryJsonLd } from '@/lib/content/jsonld';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedSitePage('gallery');
  if (!page)
    return {
      title: 'Page not published',
      robots: { index: false, follow: false },
    };
  const title = page.metaTitle ?? page.title;
  const description = page.metaDescription ?? page.intro;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: [
        { url: (page.ogImage ?? page.heroImage).src, alt: page.heroImage.alt },
      ],
    },
  };
}

export default async function GalleryPage() {
  const page = await getPublishedSitePage('gallery');
  if (!page) return <PageNotPublished />;

  const site = await getPublicSite();
  // For structured data only: a failing gallery section must not stop the page.
  const images = await getGalleryImages().catch(() => []);

  return (
    <>
      {images.length > 0 && (
        <JsonLd data={imageGalleryJsonLd(page.title, images, site)} />
      )}
      <PageHero
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Gallery' }]}
        title={page.title}
        intro={page.intro}
        image={page.heroImage}
      />
      <Section
        label="the gallery"
        skeleton={
          <SectionSkeleton variant="grid" label="Loading the gallery" />
        }
      >
        <GallerySection />
      </Section>
      <CtaBand />
    </>
  );
}
