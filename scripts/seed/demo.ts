import { seedConfig } from '@/config/seed';
import { db } from '@/db';

import { flushLogger, logger } from '../../lib/logger';
import { requiredEnv } from './lib/args';
import { runDemo } from './lib/demo';
import { seedNow, seedRandomSeed } from './lib/deterministic';
import { assertDemoAllowed, assertNotProduction } from './lib/guards';

async function main(): Promise<void> {
  assertNotProduction();
  const databaseUrl = requiredEnv('DATABASE_URL');
  assertDemoAllowed({
    databaseUrl,
    argv: process.argv.slice(2),
    allowlist: seedConfig.DEMO_DB_HOST_ALLOWLIST,
  });

  const result = await db.transaction((tx) =>
    runDemo({
      executor: tx,
      now: seedNow(),
      randomSeed: seedRandomSeed(),
    }),
  );

  logger.info(
    `Demo seed complete: ${result.reservations} reservations, ${result.enquiries} enquiries, ${result.gallery} gallery images.`,
  );
}

main()
  .then(async () => {
    await flushLogger();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error('scripts.seed.demo.failed', { error: error });
    await flushLogger();
    process.exit(1);
  });
