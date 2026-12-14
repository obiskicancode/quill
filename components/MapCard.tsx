'use client';

import { Clock, MapPin, Navigation, Phone } from 'lucide-react';
import { useState } from 'react';

import { addressHref, directionsHref, mapEmbedSrc, telHref } from '@/lib/site';
import { useSite } from '@/providers/site.provider';
import type { SiteConfig } from '@/types/site.types';

import { Reveal } from './motion/Reveal';
import { scaleIn } from './motion/variants';
import { Button, ButtonLink } from './ui/button';

type MapCardProps = {
  heading?: string;
  landmarks: { name: string; distance: string }[];
  directionsText?: string | null;
  airportNote?: string | null;
};

const fromSite = (site: SiteConfig, landmarks: MapCardProps['landmarks']) => ({
  addressLines: site.address.lines,
  reception: site.reception,
  landmarks,
  telHref: telHref(site),
  phoneDisplay: site.contact.phoneDisplay,
  embedSrc: mapEmbedSrc(site),
  directionsHref: directionsHref(site),
  addressHref: addressHref(site),
});

/** Address, directions, phone and an opt-in map from the public site settings. */
export function MapCard({
  landmarks,
  heading = 'Find us',
  directionsText,
  airportNote,
}: MapCardProps) {
  const site = useSite();
  const d = fromSite(site, landmarks);
  const [loaded, setLoaded] = useState(false);

  return (
    <section aria-labelledby="location-heading" className="section-y">
      <div className="container-page grid gap-8 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:col-span-5">
          <h2 id="location-heading" className="font-display text-h2">
            {heading}
          </h2>
          <address className="mt-6 flex gap-3 not-italic">
            <MapPin
              className="mt-1 size-5 shrink-0 text-brand-ink"
              aria-hidden
            />
            <span>
              {d.addressLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </span>
          </address>
          {d.reception && (
            <p className="mt-4 flex gap-3">
              <Clock
                className="mt-1 size-5 shrink-0 text-brand-ink"
                aria-hidden
              />
              <span>
                <span className="font-semibold">Reception: </span>
                {d.reception}
              </span>
            </p>
          )}
          {directionsText && (
            <p className="mt-4 text-small text-ink/85">{directionsText}</p>
          )}
          {airportNote && (
            <p className="mt-2 text-small text-ink/85">
              <span className="font-semibold">Airport: </span>
              {airportNote}
            </p>
          )}
          {d.landmarks.length > 0 && (
            <ul
              aria-label="Nearby landmarks"
              className="mt-4 space-y-1 text-small text-muted-foreground"
            >
              {d.landmarks.slice(0, 4).map((l) => (
                <li key={l.name}>
                  {l.name}
                  {l.distance && `, ${l.distance}`}
                </li>
              ))}
            </ul>
          )}
          {/* Wrap rather than switch to a row at `sm`: two nowrap buttons need
              ~400px side by side, and at 390-420px viewports the row is wider
              than the content box, which put the whole page into horizontal
              scroll. */}
          <div className="mt-8 flex flex-wrap gap-3">
            {d.directionsHref ? (
              <ButtonLink
                href={d.directionsHref}
                external
                icon={<Navigation className="size-5" aria-hidden />}
              >
                Get Directions
                <span className="sr-only"> (opens in a new tab)</span>
              </ButtonLink>
            ) : (
              <Button
                disabled
                icon={<Navigation className="size-5" aria-hidden />}
              >
                Get Directions
              </Button>
            )}
            <ButtonLink
              href={d.telHref}
              variant="secondary"
              icon={<Phone className="size-5" aria-hidden />}
            >
              {d.phoneDisplay ? `Call ${d.phoneDisplay}` : 'Call reception'}
            </ButtonLink>
          </div>
        </Reveal>

        <Reveal className="lg:col-span-7" variants={scaleIn} delay={0.12}>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card bg-ink/10 md:aspect-[16/10]">
            {loaded && d.embedSrc ? (
              <iframe
                title="Map showing the hotel's location"
                src={d.embedSrc}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="absolute inset-0 h-full w-full border-0"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                <MapPin className="size-10 opacity-70" aria-hidden />
                {d.embedSrc ? (
                  <Button variant="dark" onClick={() => setLoaded(true)}>
                    Show map
                  </Button>
                ) : (
                  <p className="max-w-xs text-small">
                    The map appears here once the hotel address is added.
                  </p>
                )}
                {d.addressHref && (
                  <a
                    href={d.addressHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                  >
                    Open the address in Maps
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
