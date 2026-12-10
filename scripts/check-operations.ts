/** Run from the deployment monitor; a nonzero exit requests operator attention. */

import { sql } from 'drizzle-orm';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { closeDb, db } from '@/db';
import { logger } from '@/lib/logger';
import { assertWorkerReady } from '@/lib/workers/health';

async function check() {
  await assertWorkerReady();
  const result = await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM payments WHERE type='refund' AND status='pending' AND
        (refund_last_error IS NOT NULL OR created_at < now()-interval '30 minutes')) AS refunds_needing_review,
      (SELECT count(*)::int FROM notification_logs WHERE status='failed' OR
        (status='queued' AND created_at < now()-interval '30 minutes')) AS notifications_needing_review,
      (SELECT count(*)::int FROM reservations r WHERE status='pending' AND confirmation_mode='instant'
        AND EXISTS (SELECT 1 FROM payments p WHERE p.reservation_id=r.id AND p.status='paid' AND p.type!='refund')
        AND updated_at < now()-interval '5 minutes') AS bookings_needing_review,
      (SELECT count(*)::int FROM background_tasks WHERE state IN ('blocked','dead')) AS tasks_needing_review,
      (SELECT count(*)::int FROM background_tasks WHERE state='running' AND lease_expires_at < now()) AS expired_task_leases,
      (SELECT count(*)::int FROM background_tasks WHERE state='pending' AND available_at < now()-interval '5 minutes') AS overdue_tasks,
      (SELECT coalesce(max(greatest(0,extract(epoch FROM now()-available_at))),0)::int FROM background_tasks WHERE state='pending') AS oldest_due_task_seconds,
      (SELECT coalesce(max(greatest(0,extract(epoch FROM now()-available_at))),0)::int FROM background_tasks WHERE state='pending' AND published_at IS NULL) AS oldest_unpublished_task_seconds
  `);
  const metrics = result.rows[0] as Record<string, number>;
  logger.info('operations.metrics', metrics);
  const {
    oldest_due_task_seconds,
    oldest_unpublished_task_seconds,
    ...counts
  } = metrics;
  if (
    Object.values(counts).some((n) => Number(n) > 0) ||
    oldest_due_task_seconds > 300 ||
    oldest_unpublished_task_seconds > 300
  )
    throw new Error(
      ERROR_MESSAGES.UNRESOLVED_BOOKING_REFUND_OR_DELIVERY_OBLIGATIONS_REQUIRE_REVIEW,
    );
}
check()
  .catch((error) => {
    logger.error('operations.attention_required', { error });
    process.exitCode = 1;
  })
  .finally(closeDb);
