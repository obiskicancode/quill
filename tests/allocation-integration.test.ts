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

test('batched availability preserves half-open windows, booking exclusions and weekend pricing', async (t) => {
  const url = testConfig.REMEDIATION_TEST_DATABASE_URL;
  if (!url)
    return t.skip(
      'Set REMEDIATION_TEST_DATABASE_URL to a disposable migrated local DB',
    );
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  const { closeDb } = await import('@/db');
  const { countAvailableRoomsForStays } =
    await import('@/lib/db/repositories/rooms.repo');
  const { fetchAvailability } = await import('@/lib/rooms/availability');
  const { addDays, fromISO, zonedClock } = await import('@/lib/dates');
  const client = new Client({ connectionString: url });
  const type = randomUUID();
  const room = randomUUID();
  const inactiveRoom = randomUUID();
  const booking = randomUUID();
  const week = addDays(zonedClock().today, 14);
  const checkIn = addDays(week, (5 - fromISO(week).getDay() + 7) % 7);
  const checkOut = addDays(checkIn, 1);
  const following = addDays(checkOut, 1);

  await client.connect();
  try {
    await client.query(
      'INSERT INTO room_types (id, name, slug) VALUES ($1,$2,$2)',
      [type, type],
    );
    await client.query(
      'INSERT INTO rooms (id,room_type_id,room_number,is_active) VALUES ($1,$3,$4,true),($2,$3,$5,false)',
      [room, inactiveRoom, type, room.slice(0, 12), inactiveRoom.slice(0, 12)],
    );
    await client.query(
      `INSERT INTO reservations (id, reference, room_id, room_type_id, guest_name, guest_phone, guest_email_missing, check_in, check_out, nights)
       VALUES ($1,$2,$3,$4,'Test Guest','12345678',true,$5,$6,1)`,
      [booking, booking.slice(0, 18), room, type, checkIn, checkOut],
    );

    const first = { checkIn, checkOut };
    const second = { checkIn: checkOut, checkOut: following };
    const [blocked, available] = await countAvailableRoomsForStays(
      [type],
      [first, second],
    );
    assert.equal(blocked.get(type), undefined);
    assert.equal(available.get(type), 1);

    const [excludingOwnBooking] = await countAvailableRoomsForStays(
      [type],
      [first],
      booking,
    );
    assert.equal(excludingOwnBooking.get(type), 1);

    const rooms = [
      {
        id: type,
        name: 'Test room',
        maxAdults: 2,
        maxChildren: 0,
        basePriceNgn: 50000,
        weekendPriceNgn: 60000,
        showPrice: true,
        minStayNights: 1,
      },
    ];
    const stay = { ...first, adults: 2, children: 0 };
    const soldOut = (await fetchAvailability(stay, rooms))[type];
    assert.equal(soldOut.status, 'sold-out');
    if (soldOut.status === 'sold-out') {
      assert.equal(soldOut.suggestions.length, 3);
      assert.ok(
        soldOut.suggestions.every(
          (suggestion) => suggestion.checkIn !== checkIn,
        ),
      );
    }
    assert.deepEqual((await fetchAvailability(stay, rooms, booking))[type], {
      status: 'available',
      remaining: 1,
      nights: 1,
      totalNgn: 60000,
      averageNgn: 60000,
      weekendNights: 1,
    });
  } finally {
    await client.query('DELETE FROM reservations WHERE id=$1', [booking]);
    await client.query('DELETE FROM rooms WHERE id IN ($1,$2)', [
      room,
      inactiveRoom,
    ]);
    await client.query('DELETE FROM room_types WHERE id=$1', [type]);
    await client.end();
    await closeDb();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});
