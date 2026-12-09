import { ERROR_MESSAGES } from '@/constants/error-messages';

const isProd = process.env.NODE_ENV === 'production';
const paymentProvider =
  process.env.PAYMENT_PROVIDER?.trim().toLowerCase() || 'paystack';

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || process.env.AUTH_SECRET;
const REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || process.env.AUTH_SECRET;

export const config = {
  isDev: !isProd,
  isProd,
  SITE: {
    NAME: process.env.NEXT_PUBLIC_SITE_NAME ?? 'Quill Apartments',
    URL: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3002',
  },
  WORKER: {
    LIFECYCLE_INTERVAL_MS: process.env.LIFECYCLE_INTERVAL_MS ?? '60000',
  },
  DB: {
    URL: process.env.DATABASE_URL || '',
  },
  BOOKING: {
    COOKIE_SECRET: process.env.BOOKING_COOKIE_SECRET,
  },
  ADMIN: {
    MFA_ENCRYPTION_KEY: process.env.ADMIN_MFA_ENCRYPTION_KEY,
    CSRF_SECRET: process.env.ADMIN_CSRF_SECRET,
  },
  MAINTENANCE_MODE: process.env.MAINTENANCE_MODE === 'true',
  JWT: {
    ACCESS_SECRET: ACCESS_SECRET || '',
    REFRESH_SECRET: REFRESH_SECRET || '',
    ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  STORAGE: {
    LOCAL_ENABLED: process.env.NODE_ENV === 'development',
    PROVIDER:
      process.env.STORAGE_PROVIDER?.trim().toLowerCase() ||
      (process.env.NODE_ENV === 'development' ? 'local' : 'oracle'),
    ORACLE: {
      BUCKETS: {
        receipts: process.env.STORAGE_ORACLE_RECEIPTS_BUCKET,
        brand: process.env.STORAGE_ORACLE_BRAND_BUCKET,
        rooms: process.env.STORAGE_ORACLE_ROOMS_BUCKET,
        gallery: process.env.STORAGE_ORACLE_GALLERY_BUCKET,
      },
      PUBLIC_BASE_URLS: {
        brand: process.env.STORAGE_ORACLE_BRAND_BASE_URL,
        rooms: process.env.STORAGE_ORACLE_ROOMS_BASE_URL,
        gallery: process.env.STORAGE_ORACLE_GALLERY_BASE_URL,
      },
      ACCESS_KEY_ID: process.env.STORAGE_ORACLE_ACCESS_KEY_ID,
      SECRET_ACCESS_KEY: process.env.STORAGE_ORACLE_SECRET_ACCESS_KEY,
      ENDPOINT: process.env.STORAGE_ORACLE_ENDPOINT || undefined,
      REGION: process.env.STORAGE_ORACLE_REGION || '',
      FORCE_PATH_STYLE:
        (process.env.STORAGE_ORACLE_FORCE_PATH_STYLE ?? 'true') === 'true',
    },
  },
  PAYMENT: {
    PROVIDER: paymentProvider,
    PAYSTACK: {
      BASE_URL: (
        process.env.PAYMENT_PAYSTACK_BASE_URL || 'https://api.paystack.co'
      ).replace(/\/+$/, ''),
      PUBLIC_KEY: process.env.PAYMENT_PAYSTACK_PUBLIC_KEY,
      SECRET_KEY: process.env.PAYMENT_PAYSTACK_SECRET_KEY,
    },
  },
  NOTIFICATIONS: {
    API_URL: process.env.NOTIFICATION_API_URL,
    API_KEY: process.env.NOTIFICATION_API_KEY,
    APPLICATION_ID: process.env.NOTIFICATION_APPLICATION_ID,
    WEBHOOK_SECRET: process.env.NOTIFICATION_WEBHOOK_SECRET,
  },
  REDIS: {
    URL: process.env.REDIS_URL,
  },
};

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
