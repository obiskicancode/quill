import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function readConfig(values: Record<string, string>) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(STORAGE_|PAYMENT_|PAYSTACK_)/.test(key),
    ),
  );
  const result = spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '-e',
      'console.log(JSON.stringify(require("./config").config))',
    ],
    {
      env: { ...env, NODE_ENV: process.env.NODE_ENV ?? 'test', ...values },
      encoding: 'utf8',
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('provider defaults agree with built-in adapters and do not invent a receipt bucket', () => {
  const config = readConfig({});
  assert.equal(config.STORAGE.PROVIDER, 'oracle');
  assert.equal(config.STORAGE.LOCAL_ENABLED, false);
  assert.equal(config.STORAGE.ORACLE.BUCKETS.receipts, undefined);
  assert.equal(config.STORAGE.ORACLE.REGION, '');
  assert.equal(config.PAYMENT.PROVIDER, 'paystack');
});

test('provider-specific config normalizes IDs and API URLs', () => {
  const config = readConfig({
    STORAGE_PROVIDER: ' ORACLE ',
    STORAGE_ORACLE_RECEIPTS_BUCKET: 'private',
    PAYMENT_PROVIDER: ' PAYSTACK ',
    PAYMENT_PAYSTACK_SECRET_KEY: 'canonical',
    PAYMENT_PAYSTACK_BASE_URL: 'https://example.com///',
  });
  assert.equal(config.STORAGE.PROVIDER, 'oracle');
  assert.equal(config.STORAGE.ORACLE.BUCKETS.receipts, 'private');
  assert.equal(config.PAYMENT.PROVIDER, 'paystack');
  assert.equal(config.PAYMENT.PAYSTACK.SECRET_KEY, 'canonical');
  assert.equal(config.PAYMENT.PAYSTACK.BASE_URL, 'https://example.com');
});

test('removed environment names cannot configure either provider', () => {
  const config = readConfig({
    STORAGE_BUCKET: 'old-bucket',
    STORAGE_ORACLE_BUCKET: 'removed-shared-bucket',
    STORAGE_ORACLE_PUBLIC_BUCKET: 'removed-public-bucket',
    STORAGE_REGION: 'old-region',
    STORAGE_ENDPOINT: 'https://old.example.com',
    STORAGE_ACCESS_KEY_ID: 'old-access',
    STORAGE_SECRET_ACCESS_KEY: 'old-secret',
    STORAGE_FORCE_PATH_STYLE: 'false',
    PAYSTACK_PUBLIC_KEY: 'old-public',
    PAYSTACK_SECRET_KEY: 'old-secret',
    PAYSTACK_BASE_URL: 'https://old.example.com',
    PAYMENT_PROVIDER_PUBLIC_KEY: 'old-public',
    PAYMENT_PROVIDER_SECRET_KEY: 'old-secret',
    PAYMENT_PROVIDER_BASE_URL: 'https://old.example.com',
    LEGACY_SUPABASE_ACCESS_KEY_ID: 'old-access',
  });
  assert.equal(config.STORAGE.ORACLE.BUCKETS.receipts, undefined);
  assert.equal(config.STORAGE.ORACLE.REGION, '');
  assert.equal(config.STORAGE.ORACLE.ENDPOINT, undefined);
  assert.equal(config.STORAGE.ORACLE.ACCESS_KEY_ID, undefined);
  assert.equal(config.STORAGE.ORACLE.SECRET_ACCESS_KEY, undefined);
  assert.equal(config.STORAGE.ORACLE.FORCE_PATH_STYLE, true);
  assert.equal(config.PAYMENT.PAYSTACK.PUBLIC_KEY, undefined);
  assert.equal(config.PAYMENT.PAYSTACK.SECRET_KEY, undefined);
  assert.equal(config.PAYMENT.PAYSTACK.BASE_URL, 'https://api.paystack.co');
});

test('storage defaults to local only in development and Oracle in production', () => {
  const dev = readConfig({ NODE_ENV: 'development' });
  assert.equal(dev.STORAGE.PROVIDER, 'local');
  assert.equal(dev.STORAGE.LOCAL_ENABLED, true);
  const prod = readConfig({
    NODE_ENV: 'production',
    STORAGE_ORACLE_RECEIPTS_BUCKET: 'receipts',
    STORAGE_ORACLE_BRAND_BUCKET: 'brand',
    STORAGE_ORACLE_ROOMS_BUCKET: 'rooms',
    STORAGE_ORACLE_GALLERY_BUCKET: 'gallery',
  });
  assert.equal(prod.STORAGE.PROVIDER, 'oracle');
  assert.equal(prod.STORAGE.LOCAL_ENABLED, false);
  assert.deepEqual(prod.STORAGE.ORACLE.BUCKETS, {
    receipts: 'receipts',
    brand: 'brand',
    rooms: 'rooms',
    gallery: 'gallery',
  });
});
