import { db } from '@/db';

import { flushLogger, logger } from '../../lib/logger';
import { runBootstrap } from './lib/bootstrap';

async function main(): Promise<void> {
  const result = await db.transaction((tx) =>
    runBootstrap({ executor: tx, now: new Date() }),
  );
  logger.info(
    `Bootstrap complete. Settings ${result.settingsCreated ? 'created' : 'already present'}; owner ${result.ownerCreated ? 'created' : 'already present'}.`,
  );
}

main()
  .then(async () => {
    await flushLogger();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error('scripts.seed.bootstrap.failed', { error: error });
    await flushLogger();
    process.exit(1);
  });
