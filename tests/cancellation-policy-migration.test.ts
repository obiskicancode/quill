import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

import { testConfig } from '@/config/testing';

import { AfterDeadlineRuleSchema } from '../schemas/settings-admin.schema';

test('cancellation migration upgrades old bootstrap data and rejects invalid policy writes', async (t) => {
  const source =
    testConfig.SEED_TEST_DATABASE_URL ??
    testConfig.REMEDIATION_TEST_DATABASE_URL;
  if (!source) return t.skip('Requires a disposable local test database');
  const url = new URL(source);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.match(url.pathname, /test/);
  const name = `quill_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Client({ connectionString: source });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() });
  const directory = await mkdtemp(
    path.join(tmpdir(), 'quill-policy-migration-'),
  );
  try {
    await cp('db/migrations', directory, { recursive: true });
    const journalPath = path.join(directory, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(journalPath, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx < 19,
    );
    await writeFile(journalPath, JSON.stringify(journal));
    const orm = drizzle(pool);
    await migrate(orm, { migrationsFolder: directory });
    await pool.query(
      "INSERT INTO hotel_settings(display_name,address,city,after_deadline_rule,refund_bps_after_window) VALUES('Preserved hotel','Test address','Lagos',$1,2500)",
      [{ kind: 'percent', value: 25 }],
    );
    await pool.query('UPDATE hotel_settings SET after_deadline_rule=$1', [
      { kind: 'percent', value: 50 },
    ]);
    await assert.rejects(migrate(orm, { migrationsFolder: 'db/migrations' }));
    assert.deepEqual(
      (await pool.query('SELECT after_deadline_rule FROM hotel_settings'))
        .rows[0].after_deadline_rule,
      { kind: 'percent', value: 50 },
      'a mismatched policy must not be guessed or partially migrated',
    );
    await pool.query('UPDATE hotel_settings SET after_deadline_rule=$1', [
      { kind: 'percent', value: 25 },
    ]);
    await migrate(orm, { migrationsFolder: 'db/migrations' });
    const settings = (
      await pool.query(
        'SELECT display_name,after_deadline_rule,refund_bps_after_window FROM hotel_settings',
      )
    ).rows[0];
    assert.equal(settings.display_name, 'Preserved hotel');
    assert.equal(settings.refund_bps_after_window, 2500);
    assert.deepEqual(
      AfterDeadlineRuleSchema.parse(settings.after_deadline_rule),
      { kind: 'refund_percent', percent: 25 },
    );
    for (const rule of [
      {},
      [],
      { kind: 'percent', value: 25 },
      { kind: 'refund_percent' },
      { kind: 'refund_percent', percent: null },
      { kind: 'refund_percent', percent: '25' },
      { kind: 'refund_percent', percent: -1 },
      { kind: 'refund_percent', percent: 101 },
    ]) {
      await assert.rejects(
        pool.query('UPDATE hotel_settings SET after_deadline_rule=$1', [
          JSON.stringify(rule),
        ]),
        (error: unknown) => (error as { code: string }).code === '23514',
      );
    }
    for (const rule of [
      { kind: 'first_night' },
      { kind: 'full' },
      { kind: 'refund_percent', percent: 0 },
      { kind: 'refund_percent', percent: 100 },
    ]) {
      await pool.query('UPDATE hotel_settings SET after_deadline_rule=$1', [
        rule,
      ]);
      assert.deepEqual(
        (await pool.query('SELECT after_deadline_rule FROM hotel_settings'))
          .rows[0].after_deadline_rule,
        rule,
      );
    }
  } finally {
    await pool.end();
    await rm(directory, { recursive: true });
    await admin.query(`DROP DATABASE "${name}"`);
    await admin.end();
  }
});
