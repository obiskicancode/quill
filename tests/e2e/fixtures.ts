import { test as base } from '@playwright/test';
import { Client, Pool } from 'pg';

import { testConfig } from '@/config/testing';
import {
  adminUrlFrom,
  databaseNameFromUrl,
  quoteIdentifier,
  replaceDatabaseName,
} from '@/scripts/seed/lib/database';

import { startIsolatedApp, unusedPort } from '../support/isolated-app';

export const E2E_AUTH_SECRET = 'synthetic-e2e-auth-secret-32-characters';
export const E2E_ADMIN_CSRF_SECRET = 'synthetic-e2e-csrf-secret-32-characters';

type WorkerFixtures = {
  databaseUrl: string;
  db: Pool;
  appUrl: string;
};

export const test = base.extend<object, WorkerFixtures>({
  databaseUrl: [
    async ({}, provide, workerInfo) => {
      const templateUrl = testConfig.E2E_TEMPLATE_DATABASE_URL?.trim();
      if (!templateUrl) {
        throw new Error(
          'E2E_TEMPLATE_DATABASE_URL is required. Run `pnpm seed:e2e` first.',
        );
      }

      if (!['localhost', '127.0.0.1'].includes(new URL(templateUrl).hostname))
        throw new Error('E2E templates must be disposable local databases');
      const templateName = databaseNameFromUrl(templateUrl);
      const workerName = `${templateName}_w${workerInfo.workerIndex}_${Date.now()}`;
      const workerUrl = replaceDatabaseName(templateUrl, workerName);
      const adminUrl = adminUrlFrom(templateUrl);
      const client = new Client({ connectionString: adminUrl });

      await client.connect();
      try {
        await client.query(
          `SELECT pg_terminate_backend(pid)
             FROM pg_stat_activity
            WHERE datname = $1
              AND pid <> pg_backend_pid()`,
          [workerName],
        );
        await client.query(
          `DROP DATABASE IF EXISTS ${quoteIdentifier(workerName)} WITH (FORCE)`,
        );
        await client.query(
          `CREATE DATABASE ${quoteIdentifier(workerName)} TEMPLATE ${quoteIdentifier(templateName)}`,
        );
      } finally {
        await client.end();
      }

      const cleanupWorkerDatabase = async () => {
        const cleanup = new Client({ connectionString: adminUrl });
        await cleanup.connect();
        try {
          await cleanup.query(
            `SELECT pg_terminate_backend(pid)
               FROM pg_stat_activity
              WHERE datname = $1
                AND pid <> pg_backend_pid()`,
            [workerName],
          );
          await cleanup.query(
            `DROP DATABASE IF EXISTS ${quoteIdentifier(workerName)} WITH (FORCE)`,
          );
        } finally {
          await cleanup.end();
        }
      };

      await provide(workerUrl).finally(cleanupWorkerDatabase);
    },
    { scope: 'worker' },
  ],
  appUrl: [
    async ({ databaseUrl }, provide) => {
      const port = await unusedPort();
      const url = `http://127.0.0.1:${port}`;
      const app = await startIsolatedApp(
        {
          DATABASE_URL: databaseUrl,
          NEXT_PUBLIC_SITE_URL: url,
          BOOKING_COOKIE_SECRET: 'synthetic-e2e-booking-secret-32-characters',
          AUTH_SECRET: E2E_AUTH_SECRET,
          ADMIN_CSRF_SECRET: E2E_ADMIN_CSRF_SECRET,
          ADMIN_MFA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
          PAYMENT_PAYSTACK_BASE_URL: 'http://127.0.0.1:1',
        },
        port,
      );
      try {
        await provide(url);
      } finally {
        await app.stop();
      }
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  baseURL: async ({ appUrl }, provide) => {
    await provide(appUrl);
  },
  db: [
    async ({ databaseUrl }, provide) => {
      const pool = new Pool({ connectionString: databaseUrl });
      await provide(pool);
      await pool.end();
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
