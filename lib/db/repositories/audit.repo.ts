/**
 * Audit-log and seed-record persistence. Audit writes are append-only; the
 * seed registry records which fixture rows were inserted.
 */

import { desc } from 'drizzle-orm';

import { db } from '@/db';
import { auditLogs } from '@/db/schema';
import type { AuditLog, NewAuditLog } from '@/db/types';
import type { AdminRole } from '@/types/auth.types';

export async function createAuditLog(
  data: NewAuditLog,
  executor: Pick<typeof db, 'insert'> = db,
): Promise<AuditLog> {
  const [row] = await executor.insert(auditLogs).values(data).returning();
  return row;
}

export async function recordAuditLog(
  data: {
    actorId?: string | null;
    actorRole?: AdminRole | null;
    entity: string;
    entityId: string;
    action: string;
    reason?: string | null;
    changes?: Record<string, unknown> | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  executor: Pick<typeof db, 'insert'> = db,
): Promise<AuditLog> {
  return createAuditLog(
    {
      actorId: data.actorId ?? null,
      actorRole: data.actorRole ?? null,
      entity: data.entity,
      entityId: data.entityId,
      action: data.action,
      reason: data.reason ?? null,
      changes: data.changes ?? null,
      ipAddress: data.ipAddress ?? null,
      userAgent: data.userAgent ?? null,
    },
    executor,
  );
}

/** Lists the newest audit rows, up to `limit`. */
export async function listAuditLogs(limit = 100): Promise<AuditLog[]> {
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}
