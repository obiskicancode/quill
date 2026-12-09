import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Client } from 'pg';

import { testConfig } from '@/config/testing';

test('database excludes concurrent reservation/block allocation and rejects room/type mismatch', async (t) => {
  const url = testConfig.REMEDIATION_TEST_DATABASE_URL;
  if (!url)
    return t.skip(
      'Set REMEDIATION_TEST_DATABASE_URL to a disposable migrated local DB',
    );
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname))
    throw new Error('Integration test requires a local disposable database');
  const a = new Client({ connectionString: url }),
    b = new Client({ connectionString: url });
  await a.connect();
  await b.connect();
  const type = randomUUID(),
    room = randomUUID(),
    reservation = randomUUID();
  try {
    await a.query('INSERT INTO room_types(id,name,slug) VALUES($1,$2,$2)', [
      type,
      type,
    ]);
    await a.query(
      'INSERT INTO rooms(id,room_type_id,room_number) VALUES($1,$2,$3)',
      [room, type, room.slice(0, 12)],
    );
    await a.query('BEGIN');
    await a.query(
      "INSERT INTO reservations(id,reference,room_id,room_type_id,guest_name,guest_phone,guest_email_missing,check_in,check_out,nights) VALUES($1,$2,$3,$4,'Test Guest','12345678',true,'2027-01-01','2027-01-03',2)",
      [reservation, reservation.slice(0, 18), room, type],
    );
    const blocked = b
      .query(
        "INSERT INTO room_blocks(room_id,start_date,end_date) VALUES($1,'2027-01-01','2027-01-02')",
        [room],
      )
      .then(
        () => null,
        (e) => e as { code: string },
      );
    await a.query('COMMIT');
    assert.equal((await blocked)?.code, '23P01');
    await assert.rejects(
      b.query(
        "INSERT INTO reservations(reference,room_id,room_type_id,guest_name,guest_phone,guest_email_missing,check_in,check_out,nights) VALUES($1,$2,$3,'Test Guest','12345678',true,'2027-02-01','2027-02-03',2)",
        [randomUUID().slice(0, 18), room, randomUUID()],
      ),
      (e: unknown) => ['23503', '23514'].includes((e as { code: string }).code),
    );
  } finally {
    await a.query('ROLLBACK');
    await a.query('DELETE FROM reservations WHERE id=$1', [reservation]);
    await a.query('DELETE FROM rooms WHERE id=$1', [room]);
    await a.query('DELETE FROM room_types WHERE id=$1', [type]);
    await a.end();
    await b.end();
  }
});
