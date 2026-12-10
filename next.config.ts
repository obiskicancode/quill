import type { NextConfig } from 'next';

import { config as appConfig } from './config/environment';

const config: NextConfig = {
  output: 'standalone',
  // Allow isolated UI previews/builds alongside the developer's running server.
  distDir: appConfig.NEXT.DIST_DIR,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      appConfig.STORAGE.ORACLE.PUBLIC_BASE_URLS.brand,
      appConfig.STORAGE.ORACLE.PUBLIC_BASE_URLS.rooms,
      appConfig.STORAGE.ORACLE.PUBLIC_BASE_URLS.gallery,
    ]
      .filter((value): value is string => Boolean(value))
      .map((value) => {
        const url = new URL(value);
        return {
          protocol: url.protocol.slice(0, -1) as 'https' | 'http',
          hostname: url.hostname,
          port: url.port,
          pathname: `${url.pathname.replace(/\/+$/, '')}/**`,
        };
      }),
  },

  poweredByHeader: false,
  // argon2 ships a native binary; keep it out of the bundled server code.
  serverExternalPackages: ['argon2', 'winston'],
  async headers() {
    return [
      {
        // The admin area must never be indexed and never served from cache.
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

export default config;
