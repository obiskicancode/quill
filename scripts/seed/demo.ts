import { db } from '@/db';

import { flushLogger, logger } from '../../lib/logger';
import { requiredEnv } from './lib/args';
import { runDemo } from './lib/demo';
import { removeDemoImages } from './lib/demo-images';
import { seedNow, seedRandomSeed } from './lib/deterministic';
import { assertDemoAllowed, assertNotProduction } from './lib/guards';

async function main(): Promise<void> {
  assertNotProduction();
  const databaseUrl = requiredEnv('DATABASE_URL');
  assertDemoAllowed({
    databaseUrl,
    allowlist: process.env.DEMO_DB_HOST_ALLOWLIST,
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
    await removeDemoImages().catch(() => undefined);
    logger.error('scripts.seed.demo.failed', { error: error });
    await flushLogger();
    process.exit(1);
  });
