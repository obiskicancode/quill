import { Client } from 'pg';

import { assertDbUrl, config } from '../config';
import { closeDb } from '../db';
import { runLifecycleJobs } from '../lib/booking/lifecycle';
import { logger } from '../lib/logger';
import { recordWorkerHeartbeat } from '../lib/workers/health';
import { withLifecycleLock } from '../lib/workers/lock';
import { lifecycleInterval, runWorkerLoop } from '../lib/workers/loop';

async function main(): Promise<void> {
  const intervalMs = lifecycleInterval(config.WORKER.LIFECYCLE_INTERVAL_MS);
  const controller = new AbortController();
  const stop = (signal: NodeJS.Signals) => {
    if (controller.signal.aborted) return;
    logger.info('lifecycle.worker_stopping', { signal });
    controller.abort();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);

  try {
    const connectionString = assertDbUrl();
    logger.info('lifecycle.worker_started', { intervalMs });
    await runWorkerLoop({
      signal: controller.signal,
      intervalMs,
      async run() {
        const client = new Client({
          connectionString,
          connectionTimeoutMillis: 5000,
          keepAlive: true,
        });
        // Losing the lock connection invalidates exclusivity. Exit immediately
        // so this process cannot continue issuing work after another takes over.
        client.on('error', (error) => {
          logger.error('lifecycle.lock_connection_lost', {
            error,
          });
          process.exit(1);
        });
        try {
          await client.connect();
          if (controller.signal.aborted) return;
          const ran = await withLifecycleLock(client, async () => {
            const result = await runLifecycleJobs(
              controller.signal,
              recordWorkerHeartbeat,
            );
            await recordWorkerHeartbeat();
            logger.info(
              controller.signal.aborted
                ? 'lifecycle.batch_stopped'
                : 'lifecycle.job_completed',
              result,
            );
          });
          if (!ran)
            logger.info('lifecycle.batch_skipped', { reason: 'locked' });
        } finally {
          await client.end();
        }
      },
      onError(error) {
        logger.error('lifecycle.job_failed', {
          error: error,
        });
      },
    });
  } finally {
    await closeDb();
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
    logger.info('lifecycle.worker_stopped');
  }
}

main().catch((error: unknown) => {
  logger.error('lifecycle.worker_failed', {
    error: error,
  });
  process.exitCode = 1;
});
