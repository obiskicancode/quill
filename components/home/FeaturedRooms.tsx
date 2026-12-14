import { TextLink } from '@/components/ui/text-link';
import { getPublicSite } from '@/lib/content/data';
import { whatsappHref } from '@/lib/site';
import type { Room } from '@/types/site.types';

import { StaggerGroup } from '../motion/StaggerGroup';
import { StaggerItem } from '../motion/StaggerItem';
import { Tilt } from '../motion/Tilt';
import { RoomCard } from '../RoomCard';
import { SectionHeading } from '../ui/SectionHeading';

export async function FeaturedRooms({
  rooms,
  heading,
  intro,
  linkLabel,
}: {
  rooms: Room[];
  heading: string;
  intro: string;
  linkLabel: string;
}) {
  const site = await getPublicSite();

  return (
    <section aria-labelledby="rooms-heading" className="section-y pt-0">
      <div className="container-page">
        <SectionHeading
          id="rooms-heading"
          title={heading}
          intro={intro}
          action={<TextLink href="/rooms">{linkLabel}</TextLink>}
        />
        {rooms.length > 0 ? (
          <StaggerGroup
            className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
            staggerChildren={0.1}
          >
            {rooms.map((room) => (
              <StaggerItem key={room.id} scale className="h-full">
                <Tilt className="h-full">
                  <RoomCard room={room} />
                </Tilt>
              </StaggerItem>
            ))}
          </StaggerGroup>
        ) : (
          <div className="rounded-card border border-dashed border-ink/30 p-10 text-center">
            <p className="font-display text-h3">Our rooms are being updated.</p>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              Message us on WhatsApp and we will tell you what is available for
              your dates.
            </p>
            <div className="mt-4">
              <TextLink href={whatsappHref(site)} external>
                Chat on WhatsApp
              </TextLink>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
