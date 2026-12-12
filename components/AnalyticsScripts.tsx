'use client';

import Script from 'next/script';

import { getAnalyticsTrackers } from '@/lib/settings/analytics';
import { hasConsent, useConsent } from '@/providers/consent.provider';
import type { AnalyticsSettings } from '@/types/content.types';

/**
 * Loads the hotel's analytics or marketing tag, but only after the visitor has granted consent.
 * Nothing is loaded when no provider is configured, so no third-party script ships by default.
 */
export function AnalyticsScripts({
  settings,
}: {
  settings: AnalyticsSettings;
}) {
  const { consent } = useConsent();

  if (!hasConsent(consent)) return null;
  const { google, plausible, meta } = getAnalyticsTrackers(settings);
  return (
    <>
      {google && (
        <>
          <Script
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${google}`}
          />
          <Script
            id="quill-google-analytics"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${google}');`,
            }}
          />
        </>
      )}
      {plausible && (
        <Script
          strategy="afterInteractive"
          data-domain={plausible}
          src="https://plausible.io/js/script.js"
        />
      )}
      {meta && (
        <Script
          id="quill-meta-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${meta}');fbq('track','PageView');`,
          }}
        />
      )}
    </>
  );
}
