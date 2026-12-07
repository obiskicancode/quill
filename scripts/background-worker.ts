import { sql } from 'drizzle-orm';

import { assertDbUrl, config } from '../config';
import { closeDb, db } from '../db';
import { logger } from '../lib/logger';
import { taskHandlers } from '../lib/workers/handlers';
import { recordWorkerHeartbeat } from '../lib/workers/health';
import { dispatchTasks } from '../lib/workers/producer';
import { runQueueWorkers } from '../lib/workers/queue';
import { maintenanceInterval } from '../lib/workers/settings';
import { recoverTaskLeases, repairMissingTasks } from '../lib/workers/tasks';

async function main(): Promise<void> {
  const intervalMs = maintenanceInterval(config.WORKER.LIFECYCLE_INTERVAL_MS);
  const controller = new AbortController();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const stop = (signal: NodeJS.Signals) => {
    if (controller.signal.aborted) return;
    logger.info('queue.worker_stopping', { signal });
    controller.abort();
    deadline = setTimeout(() => {
      logger.error('queue.shutdown_deadline_exceeded');
      // Durable leases recover anything that could not drain. Leave 30 seconds
      // before Docker's stop deadline for process cleanup.
      process.exit(1);
    }, 270_000);
    deadline.unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  try {
    assertDbUrl();
    let nextRepairAt = 0;
    await runQueueWorkers({
      signal: controller.signal,
      intervalMs,
      handlers: taskHandlers,
      async relay(producer) {
        await recoverTaskLeases();
        if (Date.now() >= nextRepairAt) {
          const count = await repairMissingTasks();
          // Drain bounded backfill batches on startup; steady-state repair is five minutes.
          nextRepairAt = count > 0 ? 0 : Date.now() + 300_000;
        }
        for (
          let batches = 0;
          batches < 10 && !controller.signal.aborted;
          batches++
        ) {
          if ((await dispatchTasks(producer)) < 100) break;
        }
      },
      async heartbeat() {
        await db.execute(sql`SELECT 1`);
        await recordWorkerHeartbeat();
      },
    });
  } finally {
    await closeDb();
    clearTimeout(deadline);
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
    logger.info('queue.worker_stopped');
  }
}
main().catch((error: unknown) => {
  logger.error('queue.worker_failed', { error });
  process.exitCode = 1;
});
