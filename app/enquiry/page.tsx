import type { Metadata } from 'next';

import { PageHero } from '@/components/content/PageHero';
import { PageNotPublished } from '@/components/content/PageNotPublished';
import { RichText } from '@/components/content/RichText';
import { Section } from '@/components/content/Section';
import { SectionSkeleton } from '@/components/content/Skeletons';
import { CtaBand } from '@/components/CtaBand';
import { EnquiryForm } from '@/components/enquiry/EnquiryForm';
import { EnquirySection } from '@/components/enquiry/EnquirySection';
import { getHotelSettings, getPublishedSitePage } from '@/lib/content/data';
import { getRoomTypeOptions } from '@/lib/db/queries/content-data';
import { EnquiryPageContentSchema } from '@/schemas/content-admin.schema';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedSitePage('enquiry');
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

const safeRef = (ref: string | null) => {
  if (!ref) return null;
  return /^[A-Za-z0-9-]{4,30}$/.test(ref) ? ref : null;
};

export default async function EnquiryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const page = await getPublishedSitePage('enquiry');
  if (!page) return <PageNotPublished />;
  const copy = EnquiryPageContentSchema.safeParse(page.content).data ?? {};
  const sp = await searchParams;
  const get = (name: string): string | null => {
    const v = sp[name];
    return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
  };
  const [hotel, roomRows] = await Promise.all([
    getHotelSettings(),
    getRoomTypeOptions(),
  ]);
  const refCode = safeRef(get('ref'));
  const room = get('room');

  const whatsapp = `https://wa.me/${hotel.whatsappNumber}?text=${encodeURIComponent(hotel.whatsappPrefillMessage)}`;

  const source = get('from') || '/enquiry';

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Booking enquiry' }]}
        title={page.title}
        intro={page.intro}
        image={page.heroImage}
      />

      {page.body.length > 0 && (
        <div className="container-page max-w-4xl py-6">
          <RichText blocks={page.body} />
        </div>
      )}
      <EnquirySection whatsappHref={whatsapp} refCode={refCode} copy={copy} />

      <Section
        label="enquiry form"
        skeleton={
          <SectionSkeleton variant="form" label="Loading enquiry form" />
        }
      >
        <div className="container-page max-w-4xl section-y">
          <EnquiryForm
            rooms={roomRows}
            responseHours={hotel.enquiryResponseHours}
            whatsappHref={whatsapp}
            initialRoom={room}
            sourcePage={source}
          />
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
