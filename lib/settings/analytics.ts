import type { AnalyticsSettings } from '@/types/content.types';

export function getAnalyticsTrackers(settings: Partial<AnalyticsSettings>) {
  const { provider, measurementId, googleAnalyticsId, metaPixelId } = settings;
  const legacyId = typeof measurementId === 'string' ? measurementId : null;
  const google =
    googleAnalyticsId === undefined && provider === 'ga4'
      ? legacyId
      : googleAnalyticsId;
  const meta =
    metaPixelId === undefined && provider === 'meta_pixel'
      ? legacyId
      : metaPixelId;

  return {
    google:
      typeof google === 'string' && /^G-[A-Z0-9]+$/.test(google)
        ? google
        : null,
    meta: typeof meta === 'string' && /^\d{8,20}$/.test(meta) ? meta : null,
    plausible: provider === 'plausible' ? legacyId : null,
  };
}
