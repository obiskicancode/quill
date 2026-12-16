import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

import { testConfig } from '@/config/testing';

test('staff email outbox for first booking confirmations and enquiry submissions', async (t) => {
  const source = testConfig.REMEDIATION_TEST_DATABASE_URL;
  if (!source) return t.skip('Requires a disposable local PostgreSQL database');
  const url = new URL(source);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.match(url.pathname, /test|remediation|integrity/);
  const admin = new Client({ connectionString: source });
  await admin.connect();
  const database = `quill_test_${randomUUID().replaceAll('-', '')}`;
  await admin.query(`CREATE DATABASE "${database}"`);
  url.pathname = `/${database}`;
  const pool = new Pool({ connectionString: url.toString() });
  Object.assign(process.env, {
    DATABASE_URL: url.toString(),
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    NOTIFICATION_API_URL: 'http://127.0.0.1:1/api/v1',
    NOTIFICATION_API_KEY: 'synthetic-test-secret',
    NOTIFICATION_APPLICATION_ID: '11111111-1111-4111-8111-111111111111',
    NOTIFICATION_WEBHOOK_SECRET: 'synthetic-webhook-secret-32-characters',
    OWNER_EMAIL: 'owner@example.test',
    OWNER_PASSWORD: 'Synthetic-Owner-Password42!',
  });
  const { closeDb, db } = await import('../db');
  try {
    await migrate(drizzle(pool), { migrationsFolder: 'db/migrations' });
    const { runBootstrap } = await import('../scripts/seed/lib/bootstrap');
    const { runE2EData } = await import('../scripts/seed/lib/e2e-data');
    await db.transaction((tx) =>
      runBootstrap({ executor: tx, now: new Date() }),
    );
    await pool.query(
      "UPDATE hotel_settings SET contact_form_recipient='BOTH@example.test'",
    );
    await pool.query(
      `INSERT INTO notification_recipients(template_key,recipient_type,email,is_active) VALUES
      ('booking','email:booking','booking@example.test',true),
      ('enquiry','email:enquiry','enquiry@example.test',true),
      ('booking,enquiry','email:both','both@example.test',true),
      ('all','email:inactive','inactive@example.test',false)`,
    );
    await pool.query(
      "INSERT INTO notification_recipients(template_key,recipient_type,phone) VALUES('all','sms:alerts','+2348000000000')",
    );
    const roomType = (
      await pool.query(
        "INSERT INTO room_types(name,slug,base_price_minor) VALUES('Test Suite','test-alerts-suite',500000) RETURNING id",
      )
    ).rows[0].id;
    const room = (
      await pool.query(
        "INSERT INTO rooms(room_type_id,room_number) VALUES($1,'ALERT-1') RETURNING id",
        [roomType],
      )
    ).rows[0].id;
    const reservation = async (
      reference: string,
      confirmed: boolean,
      days: number,
    ) =>
      (
        await pool.query(
          `INSERT INTO reservations
         (reference,room_id,room_type_id,guest_name,guest_email_missing,guest_phone,check_in,check_out,nights,status,confirmed_at)
         VALUES($1,$2,$3,'Synthetic Guest',true,'+2348000000000',current_date+$5::int,current_date+$5::int+1,1,$4,
         CASE WHEN $4::reservation_status='confirmed' THEN now() ELSE NULL END)
         RETURNING id`,
          [
            reference,
            room,
            roomType,
            confirmed ? 'confirmed' : 'pending',
            days,
          ],
        )
      ).rows[0].id as string;
    const booking = await reservation('TEST-STAFF-PENDING', false, 25);
    const instant = await reservation('TEST-STAFF-INSTANT', true, 27);
    const demo = await reservation('DEMO-STAFF-TEST', true, 29);
    const bookingAlerts = async (id: string) =>
      (
        await pool.query(
          `SELECT n.recipient,t.kind FROM notification_logs n JOIN background_tasks t ON t.record_id=n.id
         WHERE n.template_key='staff_new_booking' AND n.reservation_id=$1 ORDER BY n.recipient`,
          [id],
        )
      ).rows;
    const subscribed = [
      { recipient: 'booking@example.test', kind: 'notification' },
      { recipient: 'both@example.test', kind: 'notification' },
    ];
    assert.deepEqual(await bookingAlerts(booking), []);
    assert.deepEqual(await bookingAlerts(instant), subscribed);
    assert.deepEqual(await bookingAlerts(demo), []);
    for (let index = 0; index < 2; index++) {
      await pool.query(
        "UPDATE reservations SET status='confirmed',confirmed_at=now() WHERE id=$1",
        [booking],
      );
      assert.deepEqual(await bookingAlerts(booking), subscribed);
    }

    const { POST } = await import('../app/api/enquiries/route');
    const contact = {
      name: 'Synthetic Contact',
      email: 'guest@example.test',
      topic: 'general',
      message: 'Synthetic contact message for staff notification coverage.',
      consent: true,
      source_page: '/contact',
      idempotencyKey: randomUUID(),
    };
    const submit = (data: typeof contact) =>
      POST(
        new Request('http://localhost:3000/api/enquiries', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      );
    const [first, replay] = await Promise.all([
      submit(contact),
      submit(contact),
    ]);
    assert.deepEqual([first.status, replay.status].sort(), [200, 201]);
    assert.equal(
      (await first.json()).data.reference,
      (await replay.json()).data.reference,
    );
    const enquiryAlerts = async () =>
      (
        await pool.query(
          `SELECT n.recipient,t.kind FROM notification_logs n JOIN background_tasks t ON t.record_id=n.id
         WHERE n.template_key='staff_new_enquiry' ORDER BY n.recipient`,
        )
      ).rows;
    assert.deepEqual(await enquiryAlerts(), [
      { recipient: 'both@example.test', kind: 'notification' },
      { recipient: 'enquiry@example.test', kind: 'notification' },
    ]);
    await pool.query(
      "UPDATE hotel_settings SET contact_form_recipient='contact-team@example.test'",
    );
    const forwarded = await submit({
      ...contact,
      idempotencyKey: randomUUID(),
    });
    assert.equal(forwarded.status, 201);
    assert.deepEqual(
      (await enquiryAlerts()).map((r) => r.recipient),
      [
        'both@example.test',
        'both@example.test',
        'contact-team@example.test',
        'enquiry@example.test',
        'enquiry@example.test',
      ],
    );
    const acknowledgements = await pool.query(
      "SELECT recipient FROM notification_logs WHERE template_key='enquiry_auto_reply' ORDER BY recipient",
    );
    assert.deepEqual(acknowledgements.rows, [
      { recipient: 'guest@example.test' },
      { recipient: 'guest@example.test' },
    ]);

    const {
      queueArrivalReminders,
      queueGuestPaymentNotice,
      isGuestEventObsolete,
    } = await import('../lib/notifications/guest-events');
    const { loadStoredReservation } = await import('../lib/booking/store');
    const { notificationLogs } = await import('../db/schema');
    const { buildNotificationInput } =
      await import('../lib/notifications/payload');
    const { checkOutReservation } =
      await import('../lib/db/repositories/dashboard.repo');
    const { eq } = await import('drizzle-orm');
    await db.transaction((tx) => runE2EData(tx));
    const email = 'stay@example.test';
    const now = new Date('2090-07-14T12:00:00Z');
    await pool.query(
      "UPDATE reservations SET check_in='2090-07-15', check_out='2090-07-16', guest_email=$2, guest_email_missing=false, snapshot=(SELECT snapshot FROM reservations WHERE reference='E2E-0001') WHERE id=$1",
      [instant, email],
    );
    const reminders = await Promise.all([
      queueArrivalReminders(now),
      queueArrivalReminders(now),
    ]);
    assert.equal(
      reminders.reduce((sum, n) => sum + n, 0),
      1,
    );
    const [reminder] = await db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.templateKey, 'arrival_reminder'));
    assert.equal(reminder.recipient, email);

    await pool.query(
      'UPDATE reservations SET total_minor=100000, amount_paid_minor=100000, amount_refunded_minor=20005, balance_minor=20005 WHERE id=$1',
      [instant],
    );
    const staffNotice = await buildNotificationInput({
      ...reminder,
      templateKey: 'staff_new_booking',
    });
    assert.equal(staffNotice.variables.payment_status, 'partially_paid');
    const confirmation = await buildNotificationInput({
      ...reminder,
      templateKey: 'booking_confirmation',
    });
    assert.equal(confirmation.variables.paid_amount, '₦799.95');
    assert.equal(confirmation.variables.balance_amount, '₦200.05');
    assert.equal(await isGuestEventObsolete(reminder, now), false);
    assert.equal(
      await isGuestEventObsolete(reminder, new Date('2090-07-14T23:00:00Z')),
      true,
    );
    await pool.query(
      "UPDATE reservations SET status='checked_in' WHERE id=$1",
      [instant],
    );
    assert.equal(await isGuestEventObsolete(reminder, now), true);

    const staff = (await pool.query('SELECT id FROM staff_users LIMIT 1'))
      .rows[0].id;
    await assert.rejects(checkOutReservation(instant, staff), /balance/);
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM notification_logs WHERE template_key='thank_you'",
        )
      ).rows[0].n,
      0,
    );
    await pool.query(
      `INSERT INTO payments(reservation_id,reference,provider,type,status,amount_minor,currency,paid_at)
    VALUES ($1,'STAFF-CHECKOUT-CASH','cash','full','paid',100000,'NGN',now())`,
      [instant],
    );
    await checkOutReservation(instant, staff);
    const [thankYou] = await db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.templateKey, 'thank_you'));
    assert.equal(thankYou.recipient, email);
    assert.equal(
      (await buildNotificationInput(thankYou)).template_code,
      'thank_you',
    );

    const r = await loadStoredReservation('TEST-STAFF-INSTANT');
    assert.ok(r);
    const dueAt = Date.now() + 600_000;
    await queueGuestPaymentNotice(db, r, {
      kind: 'online',
      amountMinor: 750_075,
      dueAt,
      url: 'https://pay.example.test/checkout/fixture',
      paymentReference: 'E2E-HOSTED',
    });
    await queueGuestPaymentNotice(db, r, {
      kind: 'bank_transfer',
      amountMinor: 750_075,
      dueAt,
      bank: {
        bankName: 'Fixture Bank',
        accountName: 'Test Hotel',
        accountNumber: '1234567890',
      },
    });
    for (const key of ['payment_link', 'bank_transfer_instructions'] as const) {
      const [notice] = await db
        .select()
        .from(notificationLogs)
        .where(eq(notificationLogs.templateKey, key));
      assert.equal(notice.recipient, email);
      const payload = await buildNotificationInput(notice);
      assert.equal(payload.template_code, key);
      assert.equal(payload.variables.amount_due, '₦7,500.75');
      const { prepareNotification } =
        await import('../lib/notifications/worker');
      await pool.query(
        'UPDATE notification_logs SET submission_payload=$2 WHERE id=$1',
        [notice.id, JSON.stringify({ ...payload, from: 'tests@example.test' })],
      );
      const decision = await prepareNotification(notice.id);
      assert.equal(decision.state, 'dead');
      await db.transaction(async (tx) => decision.apply?.(tx));
      assert.equal(await isGuestEventObsolete(notice), true);
    }
    const { queueFailedNotificationLogs } =
      await import('../lib/db/repositories/notifications.repo');
    await pool.query(`
      INSERT INTO notification_logs(template_key,channel,recipient,status,provider_response)
      SELECT 'payment_link','email','already@example.test','failed','{"resendNotificationId":"already-queued"}'::jsonb
      FROM generate_series(1, 50)
    `);
    const accepted = await pool.query<{ id: string }>(`
      INSERT INTO notification_logs(template_key,channel,recipient,status,service_notification_id)
      VALUES('payment_link','email','retry@example.test','failed','22222222-2222-4222-8222-222222222222')
      RETURNING id
    `);
    const bulkRetries = await Promise.all([
      queueFailedNotificationLogs({ templateKey: 'payment_link' }),
      queueFailedNotificationLogs({ templateKey: 'payment_link' }),
    ]);
    assert.equal(
      bulkRetries.reduce((sum, run) => sum + run.retriedCount, 0),
      1,
    );
    const resends = await pool.query(
      "SELECT id FROM notification_logs WHERE provider_response->>'resendOf'=$1",
      [accepted.rows[0].id],
    );
    assert.equal(resends.rowCount, 1);
    assert.deepEqual(
      await queueFailedNotificationLogs({ templateKey: 'payment_link' }),
      {
        eligibleCount: 0,
        retriedCount: 0,
      },
    );
  } finally {
    try {
      await Promise.all([closeDb(), pool.end()]);
      // pg can resolve pool.end() before the server finishes closing sessions.
      // A normal drop lets those sessions exit without sending them SIGTERM.
      await admin.query(`DROP DATABASE "${database}"`);
    } finally {
      await admin.end();
    }
  }
});
