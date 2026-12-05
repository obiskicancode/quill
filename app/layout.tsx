import { Figtree, Young_Serif } from 'next/font/google';
import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';

import { AnalyticsScripts } from '@/components/AnalyticsScripts';
import { ConsentBanner } from '@/components/ConsentBanner';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { HideOnCheckout } from '@/components/HideOnCheckout';
import { StickyBookBar } from '@/components/StickyBookBar';
import { Toaster } from '@/components/ui/toast';
import { WhatsAppFab } from '@/components/WhatsAppFab';
import {
  getConsentSettings,
  getHotelSettings,
  getPublicSite,
} from '@/lib/content/data';
import { getContrastRatio } from '@/lib/settings/contrast';
import { ConsentProvider } from '@/providers/consent.provider';
import { QueryProvider } from '@/providers/query.provider';
import { SiteProvider } from '@/providers/site.provider';

import './globals.css';

export const dynamic = 'force-dynamic';

const display = Young_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-display',
  display: 'swap',
});
const body = Figtree({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite();
  return {
    metadataBase: new URL(site.url),
    title: {
      default: `${site.name}: book direct`,
      template: `%s | ${site.name}`,
    },
    description: site.description,
    ...(site.faviconUrl ? { icons: { icon: site.faviconUrl } } : {}),
    openGraph: {
      title: site.name,
      description: site.description,
      type: 'website',
      locale: 'en_NG',
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#1C2126',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [consent, settings, site] = await Promise.all([
    getConsentSettings(),
    getHotelSettings(),
    getPublicSite(),
  ]);
  const analytics = settings.analytics;
  const validColor = (value: string | null | undefined) =>
    value && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
  const primary = validColor(site.brandColors?.primary);
  const secondary = validColor(site.brandColors?.secondary);
  const foreground = (color: string) =>
    getContrastRatio(color, '#1c2126') >= getContrastRatio(color, '#ffffff')
      ? '#1c2126'
      : '#ffffff';
  const brandStyle: CSSProperties & Record<`--${string}`, string | undefined> =
    {
      '--primary': primary,
      '--brand': primary,
      '--primary-foreground': primary ? foreground(primary) : undefined,
      '--brand-hover': primary
        ? `color-mix(in srgb, ${primary}, black 6%)`
        : undefined,
      '--brand-pressed': primary
        ? `color-mix(in srgb, ${primary}, black 15%)`
        : undefined,
      '--brand-ink': primary
        ? `color-mix(in srgb, ${primary}, black 50%)`
        : undefined,
      '--secondary': secondary,
      '--secondary-foreground': secondary ? foreground(secondary) : undefined,
    };
  return (
    <html lang="en-NG" className={`${display.variable} ${body.variable}`}>
      <body
        style={brandStyle}
        className="min-w-62.5 font-sans text-body antialiased"
      >
        <QueryProvider>
          <SiteProvider site={site}>
            <ConsentProvider>
              <a
                href="#main"
                className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-3 focus:text-white"
              >
                Skip to main content
              </a>
              <HideOnCheckout>
                <Header />
              </HideOnCheckout>
              <main id="main">{children}</main>
              <HideOnCheckout>
                <Footer site={site} />
                <StickyBookBar />
                <WhatsAppFab />
              </HideOnCheckout>
              <HideOnCheckout>
                <ConsentBanner
                  enabled={consent.enabled}
                  privacyHref={consent.privacyPolicyHref}
                />
                <AnalyticsScripts settings={analytics} />
              </HideOnCheckout>
            </ConsentProvider>
          </SiteProvider>
          <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}
