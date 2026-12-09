import { ERROR_MESSAGES } from '@/constants/error-messages';

import { config } from './environment';

export { config };

export function assertBookingSecret() {
  if (!config.BOOKING.COOKIE_SECRET && config.isProd)
    throw new Error(ERROR_MESSAGES.BOOKING_COOKIE_SECRET_MISSING);

  return (
    config.BOOKING.COOKIE_SECRET || 'dev-only-booking-cookie-secret-change-me'
  );
}

export function assertCsrfSecret() {
  if (!config.ADMIN.CSRF_SECRET && config.isProd)
    throw new Error(ERROR_MESSAGES.ADMIN_CSRF_FAILED);

  return config.ADMIN.CSRF_SECRET || 'dev-only-admin-csrf-secret-change-me';
}

export function assertDbUrl() {
  if (!config.DB.URL) {
    throw new Error(ERROR_MESSAGES.DATABASE_URL_MISSING);
  }

  return config.DB.URL;
}

export function assertAccessSecret(): string {
  const secret = config.JWT.ACCESS_SECRET;
  if (secret) return secret;
  if (config.isDev) return 'dev-only-access-secret-change-me';
  throw new Error(ERROR_MESSAGES.JWT_SECRETS_MISSING);
}

export function assertRefreshSecret(): string {
  const secret = config.JWT.REFRESH_SECRET;
  if (secret) return secret;
  if (config.isDev) return 'dev-only-refresh-secret-change-me';
  throw new Error(ERROR_MESSAGES.JWT_SECRETS_MISSING);
}
