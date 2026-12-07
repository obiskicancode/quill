import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import {
  adminUrlFrom,
  createDatabase,
  dropDatabase,
  replaceDatabaseName,
  runMigrations,
} from '../scripts/seed/lib/database';
import {
  DEMO_ASSET_ROOT,
  DEMO_PROOF_ROOT,
  removeDemoImages,
} from '../scripts/seed/lib/demo-images';
import { databaseHost } from '../scripts/seed/lib/guards';
import type { SeedExecutor } from '../scripts/seed/lib/seed-records';

const FIXED_NOW = new Date('2026-11-13T12:00:00.000Z');

function testBaseUrl(): string | null {
  const explicit = process.env.SEED_TEST_DATABASE_URL?.trim();
  if (explicit) return explicit;

  const fallback = process.env.DATABASE_URL?.trim();
  if (!fallback) return null;
  const host = databaseHost(fallback);
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') {
    return null;
  }
  return fallback;
}

async function count(pool: Pool, sql: string): Promise<number> {
  const result = await pool.query<{ count: number }>(sql);
  return result.rows[0]?.count ?? -1;
}

describe('Seed bootstrap, demo and reset integration', () => {
  it('1. Bootstraps safely, seeds demo deterministically and resets demo only', async (t) => {
    const baseUrl = testBaseUrl();
    if (!baseUrl) {
      t.skip('Set SEED_TEST_DATABASE_URL or a local DATABASE_URL');
      return;
    }

    const scratchName = `quill_seed_test_${process.pid}_${Date.now()}`;
    const scratchUrl = replaceDatabaseName(baseUrl, scratchName);
    const adminUrl = adminUrlFrom(baseUrl);

    try {
      await createDatabase(adminUrl, scratchName);
    } catch (error) {
      throw new Error('Explicit seed test database is unavailable.', {
        cause: error,
      });
    }

    const savedEnv = {
      DATABASE_URL: process.env.DATABASE_URL,
      NOTIFICATION_RECIPIENT_EMAIL: process.env.NOTIFICATION_RECIPIENT_EMAIL,
      OWNER_EMAIL: process.env.OWNER_EMAIL,
      OWNER_PASSWORD: process.env.OWNER_PASSWORD,
      OWNER_FIRST_NAME: process.env.OWNER_FIRST_NAME,
      OWNER_LAST_NAME: process.env.OWNER_LAST_NAME,
      DEMO_OWNER_PASSWORD: process.env.DEMO_OWNER_PASSWORD,
      DEMO_MANAGER_PASSWORD: process.env.DEMO_MANAGER_PASSWORD,
      DEMO_RECEPTION_PASSWORD: process.env.DEMO_RECEPTION_PASSWORD,
    };

    process.env.NOTIFICATION_RECIPIENT_EMAIL = 'seed-test@example.test';
    process.env.OWNER_EMAIL = 'seed.test.owner@example.test';
    process.env.OWNER_PASSWORD = 'SeedTest!Owner1';
    process.env.OWNER_FIRST_NAME = 'Seed';
    process.env.OWNER_LAST_NAME = 'Owner';
    process.env.DEMO_OWNER_PASSWORD = 'DemoOwner!Pass1';
    process.env.DEMO_MANAGER_PASSWORD = 'DemoManager!Pass1';
    process.env.DEMO_RECEPTION_PASSWORD = 'DemoReception!Pass1';
    process.env.DATABASE_URL = scratchUrl;

    const { runBootstrap } = await import('../scripts/seed/lib/bootstrap');
    const { runDemo } = await import('../scripts/seed/lib/demo');
    const { runResetDemo } = await import('../scripts/seed/lib/reset-demo');

    let pool: Pool | null = null;
    try {
      await runMigrations(scratchUrl);
      pool = new Pool({ connectionString: scratchUrl });
      const database = drizzle(pool);
      const executor = (tx: unknown) => tx as SeedExecutor;

      await database.transaction((tx) =>
        runBootstrap({ executor: executor(tx), now: FIXED_NOW }),
      );

      assert.equal(
        await count(pool, 'SELECT count(*)::int AS count FROM hotel_settings'),
        1,
      );
      assert.equal(
        await count(pool, 'SELECT count(*)::int AS count FROM site_pages'),
        9,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM site_pages WHERE status = 'draft'",
        ),
        9,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM staff_users WHERE role = 'owner'",
        ),
        1,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM seed_records WHERE seed_name = 'demo'",
        ),
        0,
      );

      await database.transaction((tx) =>
        runBootstrap({ executor: executor(tx), now: FIXED_NOW }),
      );
      assert.equal(
        await count(pool, 'SELECT count(*)::int AS count FROM site_pages'),
        9,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM staff_users WHERE role = 'owner'",
        ),
        1,
      );

      // Creating a database must never silently replace an existing one.
      await assert.rejects(createDatabase(adminUrl, scratchName));
      assert.equal(
        await count(pool, 'SELECT count(*)::int count FROM hotel_settings'),
        1,
      );
      const ownerBefore = (
        await pool.query(
          "SELECT password_hash FROM staff_users WHERE role='owner'",
        )
      ).rows[0].password_hash;
      await pool.query("UPDATE hotel_settings SET display_name='Custom hotel'");
      await pool.query(
        "UPDATE notification_templates SET body=body || E'\\nCustom hotel footer' WHERE key='booking_confirmation'",
      );
      const customBody = (
        await pool.query(
          "SELECT body FROM notification_templates WHERE key='booking_confirmation'",
        )
      ).rows[0].body;
      await database.transaction((tx) =>
        runBootstrap({ executor: executor(tx), now: FIXED_NOW }),
      );
      assert.equal(
        (await pool.query('SELECT display_name FROM hotel_settings')).rows[0]
          .display_name,
        'Custom hotel',
      );
      assert.equal(
        (
          await pool.query(
            "SELECT body FROM notification_templates WHERE key='booking_confirmation'",
          )
        ).rows[0].body,
        customBody,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT password_hash FROM staff_users WHERE role='owner'",
          )
        ).rows[0].password_hash,
        ownerBefore,
      );

      await database.transaction((tx) =>
        runDemo({
          executor: executor(tx),
          now: FIXED_NOW,
          randomSeed: 'seed-integration',
        }),
      );

      const demoReservations = await count(
        pool,
        "SELECT count(*)::int AS count FROM reservations WHERE reference LIKE 'DEMO-%'",
      );
      const demoRecords = await count(
        pool,
        "SELECT count(*)::int AS count FROM seed_records WHERE seed_name = 'demo'",
      );
      assert.ok(
        demoReservations >= 15,
        'demo should create a useful reservation mix',
      );
      assert.ok(
        demoRecords > demoReservations,
        'every demo row should be tracked',
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM reservations WHERE status = 'checked_in'",
        ),
        2,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM reservations WHERE status = 'pending'",
        ),
        5,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM reservations WHERE status = 'cancelled'",
        ),
        3,
      );
      // Database constraints alone do not validate persisted JSON or domain totals.
      const { loadStoredReservation, replaceReservationExtras } =
        await import('../lib/booking/store');
      const { buildGuestReservation } = await import('../lib/booking/view');
      const { AfterDeadlineRuleSchema, StayRulesSettingsSchema } =
        await import('../schemas/settings-admin.schema');
      const { TEMPLATE_REGISTRY, validateTemplateVariables } =
        await import('../lib/notifications/registry');
      const hotel = (await pool.query('SELECT * FROM hotel_settings')).rows[0];
      assert.ok(
        AfterDeadlineRuleSchema.safeParse(hotel.after_deadline_rule).success,
      );
      assert.ok(
        StayRulesSettingsSchema.safeParse({
          timezone: hotel.timezone,
          checkInTime: hotel.check_in_time.slice(0, 5),
          checkOutTime: hotel.check_out_time.slice(0, 5),
          minNights: hotel.min_nights,
          maxNights: hotel.max_nights,
          smokingPolicy: hotel.smoking_policy,
        }).success,
      );
      for (const template of (
        await pool.query('SELECT * FROM notification_templates')
      ).rows) {
        if (!TEMPLATE_REGISTRY[template.key]) continue;
        assert.equal(
          validateTemplateVariables(
            template.key,
            template.body,
            template.subject,
          ).valid,
          true,
          template.key,
        );
      }
      const { AboutStructuredContentSchema } =
        await import('../schemas/content-admin.schema');
      const pages = (await pool.query('SELECT slug,content FROM site_pages'))
        .rows;
      for (const page of pages) {
        assert.equal('page' in page.content, false, page.slug);
        assert.equal(typeof page.content.bodyMarkdown, 'string', page.slug);
        assert.ok(Array.isArray(page.content.body), page.slug);
      }
      assert.ok(
        AboutStructuredContentSchema.safeParse(
          pages.find((p) => p.slug === 'about').content.structured,
        ).success,
      );
      const refs = (
        await pool.query(
          "SELECT reference FROM reservations WHERE reference LIKE 'DEMO-%'",
        )
      ).rows;
      for (const row of refs) {
        const stored = await loadStoredReservation(row.reference);
        assert.ok(stored);
        const view = await buildGuestReservation(stored, 'verified');
        assert.equal(view.reference, row.reference);
        assert.equal(
          stored.snapshot.breakdown.totalMinor,
          stored.totals.totalMinor,
        );
      }
      assert.equal(
        await count(
          pool,
          `SELECT count(*)::int count FROM reservations r
        WHERE r.nights != r.check_out-r.check_in OR r.total_minor != r.subtotal_minor+r.extras_minor-r.discount_minor+r.tax_minor+r.service_charge_minor
        OR r.subtotal_minor != (SELECT coalesce(sum(n.rate_minor),0) FROM reservation_nights n WHERE n.reservation_id=r.id)
        OR r.extras_minor != (SELECT coalesce(sum(e.total_minor),0) FROM reservation_extras e WHERE e.reservation_id=r.id)`,
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          `SELECT count(*)::int count FROM reservations r WHERE
        r.amount_paid_minor != (SELECT coalesce(sum(p.amount_minor),0) FROM payments p WHERE p.reservation_id=r.id AND p.type!='refund' AND p.status='paid')
        OR r.amount_refunded_minor != (SELECT coalesce(sum(p.amount_minor),0) FROM payments p WHERE p.reservation_id=r.id AND p.type='refund' AND p.status='paid')
        OR r.balance_minor != greatest(0,r.total_minor-r.amount_paid_minor+r.amount_refunded_minor)`,
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          `SELECT count(*)::int count FROM reservation_extras e JOIN reservations r ON r.id=e.reservation_id WHERE e.total_minor != e.unit_price_minor*e.quantity*
        CASE e.pricing_unit WHEN 'per_night' THEN r.nights WHEN 'per_guest' THEN r.adults+r.children WHEN 'per_guest_per_night' THEN (r.adults+r.children)*r.nights ELSE 1 END`,
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          `SELECT count(*)::int count FROM payments r LEFT JOIN payments p ON p.id=r.refund_of_payment_id
        WHERE r.type='refund' AND (p.id IS NULL OR p.reservation_id!=r.reservation_id OR p.type='refund' OR p.amount_minor<r.amount_minor)`,
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int count FROM enquiries WHERE status='converted' AND reservation_id IS NULL",
        ),
        0,
      );
      // A failed CLI guard must not erase a previously successful seed's files.
      const rejected = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'scripts/seed/demo.ts'],
        {
          env: { ...process.env, NODE_ENV: 'production' },
          encoding: 'utf8',
        },
      );
      assert.notEqual(rejected.status, 0);
      assert.ok(
        fs.existsSync(`${DEMO_PROOF_ROOT}/demo-bank-transfer-proof.webp`),
      );

      const allowed = spawnSync(
        process.execPath,
        [
          '--import',
          'tsx',
          'scripts/seed/demo.ts',
          '--i-understand-this-is-demo-data',
        ],
        {
          env: {
            ...process.env,
            NODE_ENV: 'development',
            DEMO_DB_HOST_ALLOWLIST: '',
            SEED_NOW: FIXED_NOW.toISOString(),
          },
          encoding: 'utf8',
        },
      );
      assert.equal(allowed.status, 0, allowed.stderr);
      const { db } = await import('../db');
      const { notificationLogs } = await import('../db/schema');
      const { renderNotification } =
        await import('../lib/notifications/render');
      const [log] = await db.select().from(notificationLogs).limit(1);
      assert.ok(log);
      const rendered = await renderNotification({ ...log, body: null });
      assert.ok(!rendered.body.includes('{{'));
      assert.ok(rendered.body.includes('DEMO-'));
      await assert.rejects(
        renderNotification({ ...log, body: null, templateKey: 'paid' }),
        /not registered/,
      );

      const bookingWithExtras = (
        await pool.query(
          'SELECT id FROM reservations WHERE extras_minor > 0 LIMIT 1',
        )
      ).rows[0];
      assert.ok(bookingWithExtras);
      const originalExtras = (
        await pool.query(
          'SELECT * FROM reservation_extras WHERE reservation_id=$1 ORDER BY id',
          [bookingWithExtras.id],
        )
      ).rows;
      await assert.rejects(
        database.transaction((tx) =>
          replaceReservationExtras(
            bookingWithExtras.id,
            [
              {
                id: 'missing-catalog-extra',
                name: 'Missing extra',
                quantity: 1,
                unitLabel: 'per stay',
                totalMinor: 100,
              },
            ],
            tx,
          ),
        ),
        /not in the catalog/,
      );
      assert.deepEqual(
        (
          await pool.query(
            'SELECT * FROM reservation_extras WHERE reservation_id=$1 ORDER BY id',
            [bookingWithExtras.id],
          )
        ).rows,
        originalExtras,
      );

      const { runE2EData } = await import('../scripts/seed/lib/e2e-data');
      await database.transaction((tx) => runE2EData(executor(tx), FIXED_NOW));
      await database.transaction((tx) => runE2EData(executor(tx), FIXED_NOW));
      const e2e = await loadStoredReservation('E2E-0001');
      assert.ok(e2e);
      assert.equal(
        (await buildGuestReservation(e2e, 'verified')).reference,
        'E2E-0001',
      );
      assert.equal(e2e.totals.dueNowMinor, e2e.totals.totalMinor);

      assert.ok(fs.existsSync(`${DEMO_ASSET_ROOT}/gallery/demo-room.webp`));
      assert.ok(
        fs.existsSync(`${DEMO_PROOF_ROOT}/demo-bank-transfer-proof.webp`),
      );

      await database.transaction((tx) =>
        runDemo({
          executor: executor(tx),
          now: FIXED_NOW,
          randomSeed: 'seed-integration',
        }),
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM reservations WHERE reference LIKE 'DEMO-%'",
        ),
        demoReservations,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM seed_records WHERE seed_name = 'demo'",
        ),
        demoRecords,
      );

      const independent = '00000000-0000-4000-8000-000000000099';
      await pool.query(
        "INSERT INTO reservations(id,reference,room_id,room_type_id,guest_name,guest_phone,guest_email_missing,check_in,check_out,nights) SELECT $1,'INDEPENDENT-BOOKING',room_id,room_type_id,'Independent Guest','12345678',true,'2030-01-01','2030-01-03',2 FROM reservations WHERE reference='DEMO-0003'",
        [independent],
      );
      await assert.rejects(
        database.transaction((tx) => runResetDemo(executor(tx))),
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int count FROM reservations WHERE reference LIKE 'DEMO-%'",
        ),
        demoReservations,
      );
      assert.ok(
        fs.existsSync(`${DEMO_PROOF_ROOT}/demo-bank-transfer-proof.webp`),
      );
      await pool.query('DELETE FROM reservations WHERE id=$1', [independent]);

      await assert.rejects(
        database.transaction(async (tx) => {
          await runResetDemo(executor(tx));
          throw new Error('Simulated rollback');
        }),
        /Simulated rollback/,
      );
      assert.ok(
        fs.existsSync(`${DEMO_PROOF_ROOT}/demo-bank-transfer-proof.webp`),
      );
      const demo = (
        await pool.query(
          "SELECT id,reference FROM reservations WHERE reference='DEMO-0003'",
        )
      ).rows[0];
      await pool.query(
        "INSERT INTO notification_logs(reservation_id,template_key,channel,recipient) VALUES($1,'booking_changed','email','guest@example.test')",
        [demo.id],
      );
      await pool.query(
        "INSERT INTO idempotency_keys(key,reservation_id,expires_at) VALUES('seed-reset-regression',$1,now()+interval '1 hour')",
        [demo.id],
      );
      await pool.query(
        "INSERT INTO reservation_changes(reservation_id,check_in,check_out,breakdown,total_minor,amount_due_minor,policy,hold_expires_at,status) VALUES($1,'2027-07-01','2027-07-02','{}',0,0,'{}',now(),'completed')",
        [demo.id],
      );

      await database.transaction((tx) => runResetDemo(executor(tx)));
      await removeDemoImages();

      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM seed_records WHERE seed_name = 'demo'",
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM reservations WHERE reference LIKE 'DEMO-%'",
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM room_types WHERE slug LIKE 'demo-%'",
        ),
        0,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM staff_users WHERE email = 'demo.owner@example.test'",
        ),
        0,
      );
      assert.equal(
        await count(pool, 'SELECT count(*)::int AS count FROM hotel_settings'),
        1,
      );
      assert.equal(
        await count(pool, 'SELECT count(*)::int AS count FROM site_pages'),
        9,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM staff_users WHERE role = 'owner'",
        ),
        1,
      );
      assert.equal(fs.existsSync(DEMO_ASSET_ROOT), false);
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int count FROM reservations WHERE reference='E2E-0001'",
        ),
        1,
      );
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int count FROM room_allocations WHERE booking_key NOT IN (SELECT id FROM reservations) AND owner_kind != 'block'",
        ),
        0,
      );

      await database.transaction((tx) => runResetDemo(executor(tx)));
      await removeDemoImages();
      assert.equal(
        await count(
          pool,
          "SELECT count(*)::int AS count FROM seed_records WHERE seed_name = 'demo'",
        ),
        0,
      );
    } finally {
      const { closeDb } = await import('../db');
      await closeDb();
      if (pool) await pool.end();
      await removeDemoImages().catch(() => undefined);
      await dropDatabase(adminUrl, scratchName).catch(() => undefined);
      for (const [key, value] of Object.entries(savedEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
