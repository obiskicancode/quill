'use client';

import { reportClientError } from '@/lib/client-logger';

import './globals.css';

import { Figtree, Young_Serif } from 'next/font/google';
import { useEffect } from 'react';

import { ButtonLink } from '@/components/ui/button';
import { PageHeading } from '@/components/ui/page-heading';

const display = Young_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-display',
  display: 'swap',
});

const bodyFont = Figtree({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    reportClientError(error, 'global');
  }, [error]);

  return (
    <html lang="en-NG" className={`${display.variable} ${bodyFont.variable}`}>
      <body>
        <main className="container-page section-y">
          <div className="max-w-xl">
            <PageHeading id="gerr-title" className="font-display text-h2">
              Something went wrong
            </PageHeading>
            <p className="mt-3 text-body-lg text-ink/85">
              We ran into a technical problem. Please try again in a few
              moments.
            </p>
            <div className="mt-8">
              <ButtonLink href="/">Back to home</ButtonLink>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
