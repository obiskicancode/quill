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

test('populated migration rejects mismatches atomically and preserves original stays', async (t) => {
  const source = testConfig.REMEDIATION_TEST_DATABASE_URL;
  if (!source)
    return t.skip('Requires an explicitly supplied disposable local database');
  const url = new URL(source);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.match(url.pathname, /test|remediation/);
  const name = `quill_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Client({ connectionString: source });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() });
  const dir = await mkdtemp(path.join(tmpdir(), 'quill-migration-'));
  try {
    await cp('db/migrations', dir, { recursive: true });
    const journal = JSON.parse(
      await readFile(path.join(dir, 'meta/_journal.json'), 'utf8'),
    );
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx < 16,
    );
    await writeFile(
      path.join(dir, 'meta/_journal.json'),
      JSON.stringify(journal),
    );
    const orm = drizzle(pool);
    await migrate(orm, { migrationsFolder: dir });
    const type = randomUUID(),
      wrongType = randomUUID(),
      room = randomUUID(),
      reservation = randomUUID();
    await pool.query(
      'INSERT INTO room_types(id,name,slug) VALUES($1,$2,$2),($3,$4,$4)',
      [type, type, wrongType, wrongType],
    );
    await pool.query(
      "INSERT INTO rooms(id,room_type_id,room_number) VALUES($1,$2,'UPGRADE')",
      [room, type],
    );
    await pool.query(
      "INSERT INTO reservations(id,reference,room_id,room_type_id,guest_name,guest_phone,guest_email_missing,check_in,check_out,nights,status) VALUES($1,'TEST-UPGRADE',$2,$3,'Upgrade Guest','12345678',true,'2027-05-01','2027-05-03',2,'confirmed')",
      [reservation, room, wrongType],
    );
    await pool.query(
      "INSERT INTO reservation_changes(reservation_id,new_room_id,check_in,check_out,breakdown,total_minor,amount_due_minor,policy,hold_expires_at) VALUES($1,$2,'2027-05-02','2027-05-05','{}',300000,100000,'{}',now()+interval '1 hour')",
      [reservation, room],
    );
    const staff = randomUUID(),
      enquiry = randomUUID(),
      reply = randomUUID(),
      note = randomUUID();
    await pool.query(
      "INSERT INTO staff_users(id,email,password_hash,first_name,last_name,role) VALUES($1,'upgrade@example.test','synthetic-hash','Upgrade','Staff','manager')",
      [staff],
    );
    await pool.query(
      "INSERT INTO enquiries(id,name,email,message,converted_reservation_id) VALUES($1,'Upgrade Guest','guest@example.test','Synthetic enquiry',$2)",
      [enquiry, reservation],
    );
    await pool.query(
      "INSERT INTO enquiry_replies(id,enquiry_id,staff_user_id,message,sent_via) VALUES($1,$2,$3,'Synthetic reply','whatsapp')",
      [reply, enquiry, staff],
    );
    await pool.query(
      "INSERT INTO enquiry_notes(id,enquiry_id,staff_user_id,note) VALUES($1,$2,$3,'Synthetic note')",
      [note, enquiry, staff],
    );
    await assert.rejects(migrate(orm, { migrationsFolder: 'db/migrations' }));
    assert.equal(
      (
        await pool.query(
          "SELECT to_regclass('public.room_allocations') AS allocation",
        )
      ).rows[0].allocation,
      null,
    );
    assert.equal(
      (await pool.query('SELECT status FROM reservation_changes')).rows[0]
        .status,
      'awaiting_payment',
    );
    await pool.query('UPDATE reservations SET room_type_id=$1 WHERE id=$2', [
      type,
      reservation,
    ]);
    const orphanExtra = randomUUID();
    await pool.query(
      "INSERT INTO reservation_extras(id,reservation_id,name,quantity,unit_price_minor,total_minor,pricing_unit) VALUES($1,$2,'Missing catalog reference',1,100,100,'per_stay')",
      [orphanExtra, reservation],
    );
    await assert.rejects(migrate(orm, { migrationsFolder: 'db/migrations' }));
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int n FROM information_schema.columns WHERE table_name='enquiry_replies' AND column_name='staff_user_id'",
        )
      ).rows[0].n,
      1,
    );
    await pool.query('DELETE FROM reservation_extras WHERE id=$1', [
      orphanExtra,
    ]);
    await migrate(orm, { migrationsFolder: 'db/migrations' });
    assert.deepEqual(
      (
        await pool.query(
          'SELECT sent_by,channel,message FROM enquiry_replies WHERE id=$1',
          [reply],
        )
      ).rows[0],
      { sent_by: staff, channel: 'whatsapp', message: 'Synthetic reply' },
    );
    assert.deepEqual(
      (
        await pool.query(
          'SELECT created_by,body FROM enquiry_notes WHERE id=$1',
          [note],
        )
      ).rows[0],
      { created_by: staff, body: 'Synthetic note' },
    );
    assert.equal(
      (
        await pool.query('SELECT reservation_id FROM enquiries WHERE id=$1', [
          enquiry,
        ])
      ).rows[0].reservation_id,
      reservation,
    );
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int n FROM information_schema.columns WHERE table_schema='public' AND ((table_name='enquiries' AND column_name='converted_reservation_id') OR (table_name='enquiry_replies' AND column_name IN ('staff_user_id','sent_via')) OR (table_name='enquiry_notes' AND column_name IN ('staff_user_id','note')))",
        )
      ).rows[0].n,
      0,
    );
    const original = (
      await pool.query(
        'SELECT *, check_in::text AS check_in_date FROM reservations WHERE id=$1',
        [reservation],
      )
    ).rows[0];
    assert.equal(original.status, 'confirmed');
    assert.equal(original.check_in_date, '2027-05-01');
    assert.equal(
      (await pool.query('SELECT status FROM reservation_changes')).rows[0]
        .status,
      'expired',
    );
    assert.equal(
      (
        await pool.query(
          'SELECT count(*)::int n FROM room_allocations WHERE booking_key=$1',
          [reservation],
        )
      ).rows[0].n,
      1,
    );
  } finally {
    await pool.end();
    await rm(dir, { recursive: true, force: true });
    await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await admin.end();
  }
});
