import { and, eq, sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';

import { closeDb, db } from '../db';
import { auditLogs, backgroundTasks, staffUsers } from '../db/schema';
import { logger } from '../lib/logger';

/** Trusted operator CLI: record who resumed blocked work and why; keep attempts. */
async function main() {
  const [id, actorEmail, ...reasonParts] = process.argv.slice(2);
  const reason = reasonParts.join(' ').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id ?? '') || !actorEmail || reason.length < 10)
    throw new Error(
      ERROR_MESSAGES.USAGE_PNPM_WORKER_RESUME_TASK_ID_OWNER_EMAIL_REASON_OF_AT_LEAST_10_CHARACTERS,
    );
  await db.transaction(async (tx) => {
    const [actor] = await tx
      .select()
      .from(staffUsers)
      .where(
        and(
          eq(staffUsers.email, actorEmail),
          eq(staffUsers.isActive, true),
          eq(staffUsers.role, 'owner'),
        ),
      );
    if (!actor)
      throw new Error(
        ERROR_MESSAGES.AN_ACTIVE_OWNER_IDENTITY_IS_REQUIRED_FOR_THE_AUDIT_RECORD,
      );
    const [task] = await tx
      .update(backgroundTasks)
      .set({
        state: 'pending',
        generation: sql`${backgroundTasks.generation}+1`,
        availableAt: new Date(),
        publishedAt: null,
        dispatchToken: null,
        dispatchExpiresAt: null,
        lastError: null,
      })
      .where(
        and(eq(backgroundTasks.id, id), eq(backgroundTasks.state, 'blocked')),
      )
      .returning();
    if (!task) throw new Error(ERROR_MESSAGES.TASK_IS_NOT_BLOCKED);
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      entity: 'background_task',
      entityId: id,
      action: 'resume',
      reason,
      changes: {
        kind: task.kind,
        generation: task.generation,
        attempts: task.attempts,
      },
    });
  });
  logger.info('queue.task_resumed', { taskId: id });
}
main()
  .catch((error) => {
    logger.error('queue.resume_failed', { error });
    process.exitCode = 1;
  })
  .finally(closeDb);
