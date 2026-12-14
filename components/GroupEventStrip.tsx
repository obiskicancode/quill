import { ROOMS_PAGE_COPY } from '@/constants/public-page-copy';

import { ButtonLink } from './ui/button';

export function GroupEventStrip({
  heading,
  text,
  buttonLabel,
}: {
  heading?: string;
  text?: string;
  buttonLabel?: string;
}) {
  return (
    <section aria-labelledby="group-heading" className="section-y pb-0">
      <div className="container-page">
        <div className="on-dark flex flex-col items-start justify-between gap-6 rounded-card bg-ink p-8 text-paper md:flex-row md:items-center md:p-10">
          <div className="max-w-xl">
            <h2
              id="group-heading"
              className="font-display text-h2 text-balance"
            >
              {heading || ROOMS_PAGE_COPY.groupHeading}
            </h2>
            <p className="mt-3 text-body-lg text-paper/85">
              {text || ROOMS_PAGE_COPY.groupText}
            </p>
          </div>
          <ButtonLink href="/contact?topic=group_booking#enquiry" size="lg">
            {buttonLabel || ROOMS_PAGE_COPY.groupButtonLabel}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
