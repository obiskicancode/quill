import { CalendarSearch, MessageCircle } from 'lucide-react';

import { TextLink } from '@/components/ui/text-link';
import { ENQUIRY_PAGE_COPY } from '@/constants/public-page-copy';

import { ButtonLink } from '../ui/button';

interface EnquirySectionProps {
  whatsappHref: string;
  /** A booking reference from ?ref= to include in the intro. */
  refCode: string | null;
  copy: Partial<Record<keyof typeof ENQUIRY_PAGE_COPY, string>>;
}

export function EnquirySection({
  whatsappHref,
  refCode,
  copy,
}: EnquirySectionProps) {
  return (
    <section aria-labelledby="enquiry-intro-title" className="section-y">
      <div className="container-page max-w-3xl">
        <div>
          <h2 id="enquiry-intro-title" className="font-display text-h2">
            {copy.helpHeading || ENQUIRY_PAGE_COPY.helpHeading}
          </h2>
          <p className="mt-3 max-w-3xl text-body-lg text-ink/85">
            {copy.helpText || ENQUIRY_PAGE_COPY.helpText}
          </p>
          {refCode && (
            <p className="mt-2 text-small">
              Booking reference <strong>{refCode}</strong>
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <ButtonLink
              href={whatsappHref}
              variant="whatsapp"
              icon={<MessageCircle className="size-5" aria-hidden />}
            >
              {copy.chatButtonLabel || ENQUIRY_PAGE_COPY.chatButtonLabel}
              <span className="sr-only"> (opens in a new tab)</span>
            </ButtonLink>
            <ButtonLink
              href="/rooms"
              variant="secondary"
              icon={<CalendarSearch className="size-5" aria-hidden />}
            >
              {copy.roomsButtonLabel || ENQUIRY_PAGE_COPY.roomsButtonLabel}
            </ButtonLink>
          </div>
          <p className="mt-3 text-small text-muted-foreground">
            Want to send a general question instead?{' '}
            <TextLink href="/contact">
              {copy.contactLinkLabel || ENQUIRY_PAGE_COPY.contactLinkLabel}
            </TextLink>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
