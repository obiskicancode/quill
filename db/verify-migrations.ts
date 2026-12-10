import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';

import { flushLogger, logger } from '../lib/logger';

const migrationsDir = join(process.cwd(), 'db/migrations');
const journalPath = join(migrationsDir, 'meta/_journal.json');

function fail(message: string): never {
  throw new Error(ERROR_MESSAGES.MIGRATION_VERIFICATION_FAILED(message));
}

async function main() {
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: { tag: string }[];
  };
  const sqlFiles = readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .map((name) => name.replace(/\.sql$/, ''))
    .sort();
  const journalTags = journal.entries.map((entry) => entry.tag);

  const missingFromJournal = sqlFiles.filter(
    (tag) => !journalTags.includes(tag),
  );
  if (missingFromJournal.length > 0)
    fail(
      ERROR_MESSAGES.MIGRATION_JOURNAL_ENTRIES_MISSING(
        missingFromJournal.join(', '),
      ),
    );

  const missingFiles = journalTags.filter((tag) => !sqlFiles.includes(tag));
  if (missingFiles.length > 0)
    fail(ERROR_MESSAGES.MIGRATION_SQL_FILES_MISSING(missingFiles.join(', ')));

  const extras = readFileSync(
    join(migrationsDir, '0001_postgres_extras.sql'),
    'utf8',
  );
  if (!extras.includes('CREATE EXTENSION IF NOT EXISTS btree_gist'))
    fail(
      ERROR_MESSAGES.MIGRATION_0001_POSTGRES_EXTRAS_SQL_MUST_ENABLE_BTREE_GIST,
    );
  if (!extras.includes('DO $$'))
    fail(
      ERROR_MESSAGES.MIGRATION_0001_POSTGRES_EXTRAS_SQL_MUST_USE_GUARDED_DO_BLOCKS,
    );

  const hardening = readFileSync(
    join(migrationsDir, '0008_lifecycle_hardening.sql'),
    'utf8',
  );
  if (!hardening.includes('refund_claimed_at'))
    fail(
      ERROR_MESSAGES.MIGRATION_0008_LIFECYCLE_HARDENING_SQL_MUST_ADD_REFUND_WORKER_COLUMNS,
    );

  if (!config.DB.URL) {
    logger.info(
      'migration journal verification passed (database checks skipped)',
    );
    return;
  }

  try {
    const extensions = await db.execute(
      sql`SELECT extname FROM pg_extension WHERE extname IN ('btree_gist', 'pg_trgm', 'pgcrypto')`,
    );
    const names = new Set(
      (extensions.rows as { extname: string }[]).map((row) => row.extname),
    );
    for (const required of ['btree_gist', 'pg_trgm', 'pgcrypto']) {
      if (!names.has(required))
        fail(ERROR_MESSAGES.DATABASE_EXTENSION_MISSING(required));
    }

    const constraints = await db.execute(
      sql`
        SELECT conname FROM pg_constraint
        WHERE conname IN ('no_overlapping_reservations', 'no_overlapping_blocks', 'no_conflicting_room_allocations')
      `,
    );
    const constraintNames = new Set(
      (constraints.rows as { conname: string }[]).map((row) => row.conname),
    );
    for (const required of [
      'no_overlapping_reservations',
      'no_overlapping_blocks',
      'no_conflicting_room_allocations',
    ]) {
      if (!constraintNames.has(required))
        fail(ERROR_MESSAGES.DATABASE_CONSTRAINT_MISSING(required));
    }

    const refundColumns = await db.execute(
      sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'payments'
          AND column_name IN (
            'refund_claimed_at',
            'refund_attempts',
            'refund_last_error'
          )
      `,
    );
    const refundColumnNames = new Set(
      (refundColumns.rows as { column_name: string }[]).map(
        (row) => row.column_name,
      ),
    );
    for (const required of [
      'refund_claimed_at',
      'refund_attempts',
      'refund_last_error',
    ]) {
      if (!refundColumnNames.has(required))
        fail(ERROR_MESSAGES.DATABASE_PAYMENT_COLUMN_MISSING(required));
    }
    const allocationTriggers = await db.execute(sql`
      SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgenabled <> 'D'
        AND tgname IN ('trg_reservation_allocation','trg_block_allocation','trg_change_allocation')
    `);
    const triggers = new Set(
      (allocationTriggers.rows as { tgname: string }[]).map(
        (row) => row.tgname,
      ),
    );
    for (const name of [
      'trg_reservation_allocation',
      'trg_block_allocation',
      'trg_change_allocation',
    ])
      if (!triggers.has(name))
        fail(ERROR_MESSAGES.DATABASE_TRIGGER_MISSING(name));
    const integrityIndexes = await db.execute(sql`
      SELECT c.relname FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
      WHERE i.indisvalid AND i.indisunique AND c.relname IN ('uq_webhook_event','uq_active_reservation_change')
    `);
    const indexes = new Set(
      (integrityIndexes.rows as { relname: string }[]).map(
        (row) => row.relname,
      ),
    );
    for (const name of ['uq_webhook_event', 'uq_active_reservation_change'])
      if (!indexes.has(name))
        fail(ERROR_MESSAGES.DATABASE_UNIQUE_INDEX_MISSING(name));
    logger.info('migration journal and database verification passed');
    return;
  } catch (error) {
    logger.error('db.verify-migrations.failed', { error });
    await flushLogger();
    process.exit(1);
  }
}

main()
  .then(async () => {
    await flushLogger();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error('db.verify-migrations.failed', { error });
    await flushLogger();
    process.exit(1);
  });
