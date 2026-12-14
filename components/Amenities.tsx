import { TextLink } from '@/components/ui/text-link';
import type { Amenity } from '@/types/site.types';

import { AmenityItem } from './AmenityItem';
import { StaggerGroup } from './motion/StaggerGroup';
import { SectionHeading } from './ui/SectionHeading';

export function Amenities({
  amenities,
  heading,
  linkLabel,
}: {
  amenities: Amenity[];
  heading: string;
  linkLabel: string;
}) {
  const items = amenities.slice(0, 8);
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby="amenities-heading"
      className="on-dark bg-ink section-y text-paper"
    >
      <div className="container-page">
        <SectionHeading
          id="amenities-heading"
          title={heading}
          action={<TextLink href="/amenities">{linkLabel}</TextLink>}
        />
        <StaggerGroup
          as="ul"
          className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4"
          staggerChildren={0.07}
        >
          {items.map((amenity) => (
            <AmenityItem key={amenity.key} amenity={amenity} />
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
