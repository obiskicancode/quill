import type { Metadata } from 'next';
import { Suspense } from 'react';

import { Breadcrumb } from '@/components/Breadcrumb';
import { PageHero } from '@/components/content/PageHero';
import { PageNotPublished } from '@/components/content/PageNotPublished';
import { RichText } from '@/components/content/RichText';
import { Section } from '@/components/content/Section';
import { SectionSkeleton } from '@/components/content/Skeletons';
import { CtaBand } from '@/components/CtaBand';
import { GroupEventStrip } from '@/components/GroupEventStrip';
import { Reveal } from '@/components/motion/Reveal';
import { TextReveal } from '@/components/motion/TextReveal';
import { PolicyHighlights } from '@/components/PolicyHighlights';
import { RoomsExplorer } from '@/components/rooms/RoomsExplorer';
import { SkeletonCard } from '@/components/rooms/SkeletonCard';
import { getPublishedSitePage } from '@/lib/content/data';
import { getPublicRooms } from '@/lib/db/queries/content-data';
import { RoomsPageContentSchema } from '@/schemas/content-admin.schema';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedSitePage('rooms');
  if (!page)
    return {
      title: 'Page not published',
      robots: { index: false, follow: false },
    };
  const title = page.metaTitle ?? page.title;
  const description = page.metaDescription ?? page.intro;
  const image = page.ogImage ?? page.heroImage;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: image.src ? [{ url: image.src, alt: image.alt }] : [],
    },
  };
}

function ExplorerFallback() {
  return (
    <div className="container-page pt-10" aria-busy="true">
      <ul className="grid gap-6 lg:grid-cols-2 lg:pl-[calc(var(--rooms-rail)+2.5rem)]">
        {[0, 1].map((i) => (
          <li key={i}>
            <SkeletonCard />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function RoomsPage() {
  const page = await getPublishedSitePage('rooms');
  if (!page) return <PageNotPublished />;
  const rooms = await getPublicRooms();
  const copy: ReturnType<typeof RoomsPageContentSchema.parse> =
    RoomsPageContentSchema.safeParse(page.content).data ?? {};
  const crumbs = [{ label: 'Home', href: '/' }, { label: 'Rooms' }];
  return (
    <>
      {page.heroImage.src ? (
        <PageHero
          id="rooms-title"
          crumbs={crumbs}
          title={page.title}
          intro={page.intro}
          image={page.heroImage}
        />
      ) : (
        <section
          aria-labelledby="rooms-title"
          className="container-page pt-4 pb-8 md:pt-6 md:pb-10"
        >
          <Reveal>
            <Breadcrumb items={crumbs} />
          </Reveal>
          <TextReveal
            id="rooms-title"
            as="h1"
            text={page.title}
            onScroll={false}
            staggerChildren={0.05}
            className="mt-3 font-display text-h2 md:text-display"
          />
          <Reveal delay={0.15}>
            <p className="mt-4 max-w-2xl text-body-lg text-ink/85">
              {page.intro}
            </p>
          </Reveal>
        </section>
      )}
      {page.body.length > 0 && (
        <div className="container-page py-6">
          <RichText blocks={page.body} />
        </div>
      )}

      <Suspense fallback={<ExplorerFallback />}>
        <RoomsExplorer rooms={rooms} />
      </Suspense>

      <Section
        label="group booking"
        skeleton={
          <SectionSkeleton variant="strip" label="Loading group booking" />
        }
      >
        <Reveal>
          <GroupEventStrip
            heading={copy.groupHeading}
            text={copy.groupText}
            buttonLabel={copy.groupButtonLabel}
          />
        </Reveal>
      </Section>
      <Section
        label="the booking policies"
        skeleton={
          <SectionSkeleton
            variant="cards"
            label="Loading the booking policies"
          />
        }
      >
        <Reveal>
          <PolicyHighlights
            heading={copy.policiesHeading}
            linkLabel={copy.policiesLinkLabel}
          />
        </Reveal>
      </Section>
      <CtaBand />
    </>
  );
}
