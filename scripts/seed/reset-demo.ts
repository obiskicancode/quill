import { seedConfig } from '@/config/seed';
import { db } from '@/db';

import { flushLogger, logger } from '../../lib/logger';
import { requiredEnv } from './lib/args';
import { removeDemoImages } from './lib/demo-images';
import { assertDemoAllowed, assertNotProduction } from './lib/guards';
import { runResetDemo } from './lib/reset-demo';

async function main(): Promise<void> {
  assertNotProduction();
  const databaseUrl = requiredEnv('DATABASE_URL');
  assertDemoAllowed({
    databaseUrl,
    argv: process.argv.slice(2),
    allowlist: seedConfig.DEMO_DB_HOST_ALLOWLIST,
  });

  const result = await db.transaction((tx) => runResetDemo(tx));
  await removeDemoImages();
  logger.info(
    `Demo reset complete: removed ${result.records} tracked rows across ${result.tables} tables.`,
  );
}

main()
  .then(async () => {
    await flushLogger();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error('scripts.seed.reset-demo.failed', { error: error });
    await flushLogger();
    process.exit(1);
  });
