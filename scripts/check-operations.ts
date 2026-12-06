/** Run from the deployment monitor; a nonzero exit requests operator attention. */
import { sql } from 'drizzle-orm';

import { closeDb, db } from '@/db';
import { logger } from '@/lib/logger';
import { assertWorkerHealthy } from '@/lib/workers/health';

async function check() {
  await assertWorkerHealthy();
  const result = await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM payments WHERE type='refund' AND status='pending' AND
        (refund_last_error IS NOT NULL OR created_at < now()-interval '30 minutes')) AS refunds_needing_review,
      (SELECT count(*)::int FROM notification_logs WHERE status='failed' OR
        (status='queued' AND created_at < now()-interval '30 minutes')) AS notifications_needing_review,
      (SELECT count(*)::int FROM reservations r WHERE status='pending' AND confirmation_mode='instant'
        AND EXISTS (SELECT 1 FROM payments p WHERE p.reservation_id=r.id AND p.status='paid' AND p.type!='refund')
        AND updated_at < now()-interval '5 minutes') AS bookings_needing_review
  `);
  const metrics = result.rows[0] as Record<string, number>;
  logger.info('operations.metrics', metrics);
  if (Object.values(metrics).some((n) => Number(n) > 0))
    throw new Error(
      'Unresolved booking, refund or delivery obligations require review',
    );
}
check()
  .catch((error) => {
    logger.error('operations.attention_required', { error });
    process.exitCode = 1;
  })
  .finally(closeDb);
