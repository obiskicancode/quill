import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { seedConfig } from '@/config/seed';
import { ERROR_MESSAGES } from '@/constants/error-messages';

import { flushLogger, logger } from '../../lib/logger';
import { requiredEnv } from './lib/args';
import { runBootstrap } from './lib/bootstrap';
import {
  adminUrlFrom,
  createDatabase,
  databaseNameFromUrl,
  dropDatabase,
  replaceDatabaseName,
  runMigrations,
} from './lib/database';
import { e2eSeedEnvironment } from './lib/e2e-config';
import { runE2EData } from './lib/e2e-data';
import { assertE2ETarget, assertNotProduction } from './lib/guards';

Object.assign(process.env, e2eSeedEnvironment(seedConfig));

function templateUrlFor(baseUrl: string): string {
  if (seedConfig.E2E_TEMPLATE_DATABASE_URL?.trim()) {
    return seedConfig.E2E_TEMPLATE_DATABASE_URL.trim();
  }
  return replaceDatabaseName(
    baseUrl,
    `${databaseNameFromUrl(baseUrl)}_e2e_template`,
  );
}

async function main(): Promise<void> {
  assertNotProduction();
  const baseUrl = requiredEnv('DATABASE_URL');
  const templateUrl = templateUrlFor(baseUrl);
  assertE2ETarget(baseUrl, templateUrl);
  const templateName = databaseNameFromUrl(templateUrl);
  if (templateName === databaseNameFromUrl(baseUrl)) {
    throw new Error(
      ERROR_MESSAGES.E2E_TEMPLATE_DATABASE_URL_MUST_POINT_TO_A_SEPARATE_TEMPLATE_DATABASE_NOT_DATABASE_URL,
    );
  }
  const adminUrl = adminUrlFrom(templateUrl);

  logger.info(`Recreating E2E template database ${templateName}...`);
  await dropDatabase(adminUrl, templateName);
  await createDatabase(adminUrl, templateName);
  await runMigrations(templateUrl);

  const pool = new Pool({ connectionString: templateUrl });
  try {
    const templateDb = drizzle(pool);
    await templateDb.transaction(async (tx) => {
      await runBootstrap({ executor: tx, now: new Date() });
      await runE2EData(tx, new Date());
    });
  } finally {
    await pool.end();
  }

  logger.info('seed.e2e_template_ready', { database: templateName });
  logger.info(
    `Set E2E_TEMPLATE_DATABASE_URL to your DATABASE_URL with database name "${templateName}" for Playwright.`,
  );
}

main()
  .then(async () => {
    await flushLogger();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error('scripts.seed.e2e.failed', { error: error });
    await flushLogger();
    process.exit(1);
  });
