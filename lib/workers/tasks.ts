import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { backgroundTasks } from '@/db/schema';
import { logger } from '@/lib/logger';

export type Task = typeof backgroundTasks.$inferSelect;
export type TaskKind =
  'notification' | 'refund' | 'payment' | 'hold-expiry' | 'change-expiry';
export type TaskTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];
export type TaskResult = {
  state: 'succeeded' | 'pending' | 'blocked' | 'dead';
  delayMs?: number;
  error?: string;
  apply?: (tx: TaskTransaction) => Promise<void>;
};
export type TaskJob = { taskId: string; generation: number; payloadVersion: 1 };
export const TASK_LEASE_MS = 120_000;

export function retryDelay(attempt: number, base = 60_000): number {
  const ceiling = Math.min(
    3_600_000,
    base * 2 ** Math.min(Math.max(0, attempt - 1), 10),
  );
  return Math.min(3_600_000, Math.round(ceiling * (0.8 + Math.random() * 0.4)));
}

/** Execution leases and publication leases are deliberately independent. */
export async function recoverTaskLeases(): Promise<void> {
  await db.execute(sql`
    WITH stale AS (
      SELECT id FROM background_tasks WHERE state='running' AND lease_expires_at < now()
      ORDER BY lease_expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
    )
    UPDATE background_tasks t SET state=CASE WHEN failures >= 9 THEN 'blocked' ELSE 'pending' END, failures=failures+1, generation=generation+1,
      available_at=now(), lease_token=NULL, lease_expires_at=NULL,
      dispatch_token=NULL, dispatch_expires_at=NULL, published_at=NULL,
      last_error='Execution lease expired; previous outcome may be unknown', updated_at=now()
    FROM stale WHERE t.id=stale.id
  `);
  // A late authenticated webhook can settle work while its execution task is
  // blocked. Domain truth clears that task without requiring an operator replay.
  await db.execute(sql`
    WITH settled AS (
      SELECT t.id FROM background_tasks t
      WHERE t.state IN ('pending','blocked','dead') AND (
        (t.kind='notification' AND EXISTS (SELECT 1 FROM notification_logs n WHERE n.id=t.record_id AND (n.status='sent' OR (n.status='failed' AND n.service_notification_id IS NOT NULL)))) OR
        (t.kind='payment' AND EXISTS (SELECT 1 FROM payments p WHERE p.id=t.record_id AND p.status IN ('paid','failed'))) OR
        (t.kind='refund' AND EXISTS (SELECT 1 FROM payments p WHERE p.id=t.record_id AND p.status='paid'))
      ) ORDER BY t.updated_at,t.id LIMIT 100 FOR UPDATE SKIP LOCKED
    )
    UPDATE background_tasks t SET state='succeeded',generation=generation+1,
      dispatch_token=NULL,dispatch_expires_at=NULL,published_at=NULL,last_error=NULL,updated_at=now()
    FROM settled WHERE t.id=settled.id
  `);
}

export async function claimDispatchBatch(limit = 100): Promise<Task[]> {
  // Future work is only published shortly before due. An acknowledged publication
  // becomes recoverable after its due time + visibility grace, even after FLUSHDB.
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: backgroundTasks.id })
      .from(backgroundTasks)
      .where(
        sql`
      state='pending' AND available_at <= now()+interval '2 minutes'
      AND (dispatch_expires_at IS NULL OR dispatch_expires_at < now())
      AND (published_at IS NULL OR
        (available_at < now()-interval '60 seconds' AND published_at < now()-interval '60 seconds'))
    `,
      )
      .orderBy(backgroundTasks.availableAt, backgroundTasks.id)
      .limit(limit)
      .for('update', { skipLocked: true });
    if (!rows.length) return [];
    return tx
      .update(backgroundTasks)
      .set({
        dispatchToken: sql`gen_random_uuid()`,
        dispatchExpiresAt: sql`now()+interval '30 seconds'`,
        dispatchVersion: sql`${backgroundTasks.dispatchVersion}+1`,
        updatedAt: new Date(),
      })
      .where(
        inArray(
          backgroundTasks.id,
          rows.map((row) => row.id),
        ),
      )
      .returning();
  });
}

export async function acknowledgeDispatch(
  task: Task,
  publishedVersion = task.dispatchVersion,
): Promise<void> {
  await db
    .update(backgroundTasks)
    .set({
      publishedAt: new Date(),
      dispatchVersion: publishedVersion,
      dispatchToken: null,
      dispatchExpiresAt: null,
    })
    .where(
      and(
        eq(backgroundTasks.id, task.id),
        eq(backgroundTasks.generation, task.generation),
        eq(backgroundTasks.dispatchToken, task.dispatchToken!),
      ),
    );
}

export async function claimTask(
  job: TaskJob,
  kind?: TaskKind,
): Promise<Task | undefined> {
  if (
    job.payloadVersion !== 1 ||
    !Number.isSafeInteger(job.generation) ||
    job.generation < 1 ||
    !/^[0-9a-f-]{36}$/i.test(job.taskId)
  )
    throw new Error(ERROR_MESSAGES.INVALID_BACKGROUND_TASK_ENVELOPE);
  const [task] = await db
    .update(backgroundTasks)
    .set({
      state: 'running',
      leaseToken: randomUUID(),
      leaseExpiresAt: sql`now()+interval '120 seconds'`,
      attempts: sql`${backgroundTasks.attempts}+1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(backgroundTasks.id, job.taskId),
        eq(backgroundTasks.generation, job.generation),
        eq(backgroundTasks.state, 'pending'),
        sql`${backgroundTasks.availableAt} <= now()`,
        kind ? eq(backgroundTasks.kind, kind) : undefined,
      ),
    )
    .returning();
  return task;
}

/** Fence stale workers and commit task outcome together with domain settlement. */
export async function finishTask(
  task: Task,
  outcome: TaskResult,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(backgroundTasks)
      .where(
        and(
          eq(backgroundTasks.id, task.id),
          eq(backgroundTasks.generation, task.generation),
          eq(backgroundTasks.state, 'running'),
          eq(backgroundTasks.leaseToken, task.leaseToken!),
          sql`${backgroundTasks.leaseExpiresAt} > now()`,
        ),
      )
      .for('update');
    if (!current) return false;
    await outcome.apply?.(tx);
    const failures = outcome.error ? current.failures + 1 : 0;
    const state =
      outcome.state === 'pending' && failures >= 10 ? 'blocked' : outcome.state;
    await tx
      .update(backgroundTasks)
      .set({
        state,
        failures,
        generation:
          state === 'pending'
            ? sql`${backgroundTasks.generation}+1`
            : task.generation,
        availableAt: sql`now()+${Math.max(1000, outcome.delayMs ?? 1000)} * interval '1 millisecond'`,
        leaseToken: null,
        leaseExpiresAt: null,
        dispatchToken: null,
        dispatchExpiresAt: null,
        publishedAt: null,
        lastError: outcome.error?.slice(0, 500) ?? null,
        updatedAt: new Date(),
      })
      .where(eq(backgroundTasks.id, task.id));
    return true;
  });
}

export async function executeTask(
  job: TaskJob,
  handler: (task: Task) => Promise<TaskResult>,
  kind?: TaskKind,
): Promise<void> {
  const task = await claimTask(job, kind);
  if (!task) return;
  // Requests are bounded independently. Lease renewal also protects handlers that
  // perform several requests; a failed renewal fences subsequent settlement.
  let renewing: Promise<unknown> = Promise.resolve();
  const renewal = setInterval(() => {
    renewing = renewing
      .then(() =>
        db
          .update(backgroundTasks)
          .set({
            leaseExpiresAt: sql`now()+interval '120 seconds'`,
          })
          .where(
            and(
              eq(backgroundTasks.id, task.id),
              eq(backgroundTasks.generation, task.generation),
              eq(backgroundTasks.leaseToken, task.leaseToken!),
              eq(backgroundTasks.state, 'running'),
              sql`${backgroundTasks.leaseExpiresAt} > now()`,
            ),
          ),
      )
      .catch((error) =>
        logger.error('queue.lease_renewal_failed', { taskId: task.id, error }),
      );
  }, TASK_LEASE_MS / 4);
  renewal.unref();
  try {
    let result: TaskResult;
    try {
      result = await handler(task);
    } catch (error) {
      logger.error('queue.task_failed', {
        taskId: task.id,
        kind: task.kind,
        error,
      });
      // Unexpected failures must not loop forever. Financial obligations remain
      // in their domain tables even if their execution task needs operator review.
      result = {
        state: task.failures >= 9 ? 'blocked' : 'pending',
        delayMs: retryDelay(task.failures + 1),
        error:
          error instanceof Error ? error.message : ERROR_MESSAGES.TASK_FAILED,
      };
    }
    if (result.state === 'pending' && result.error && task.failures >= 9)
      result = { ...result, state: 'blocked' };
    let committed: boolean;
    try {
      committed = await finishTask(task, result);
    } catch (error) {
      logger.error('queue.settlement_failed', { taskId: task.id, error });
      result = {
        state: task.failures >= 9 ? 'blocked' : 'pending',
        delayMs: retryDelay(task.failures + 1),
        error:
          error instanceof Error
            ? error.message
            : ERROR_MESSAGES.DOMAIN_SETTLEMENT_FAILED,
      };
      committed = await finishTask(task, result);
    }
    logger.info(
      committed ? 'queue.task_completed' : 'queue.stale_result_ignored',
      {
        taskId: task.id,
        kind: task.kind,
        state: result.state,
      },
    );
  } finally {
    clearInterval(renewal);
    await renewing;
  }
}

export async function repairMissingTasks(): Promise<number> {
  const result = await db.execute(sql`SELECT quill_repair_tasks(100) AS count`);
  return Number(result.rows[0]?.count ?? 0);
}
