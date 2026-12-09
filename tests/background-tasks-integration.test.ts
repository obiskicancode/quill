import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

import { testConfig } from '@/config/testing';

async function waitFor(check: () => Promise<boolean>) {
  const deadline = Date.now() + 20_000;
  while (!(await check())) {
    assert.ok(Date.now() < deadline, 'Timed out waiting for durable task');
    await delay(50);
  }
}

test(
  'transactional tasks recover publication loss, fenced execution and domain retries',
  {
    timeout: 120_000,
  },
  async (t) => {
    const source = testConfig.TASK_TEST_DATABASE_URL;
    const redisUrl = testConfig.REDIS_TEST_URL;
    if (!source || !redisUrl)
      return t.skip(
        'Requires disposable TASK_TEST_DATABASE_URL and REDIS_TEST_URL',
      );
    const url = new URL(source);
    assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
    assert.match(url.pathname, /test/);
    const name = `quill_test_${randomUUID().replaceAll('-', '')}`;
    const admin = new Client({ connectionString: source });
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
    url.pathname = `/${name}`;
    const pool = new Pool({ connectionString: url.toString() });
    const { config } = await import('../config');
    const previousDb = config.DB.URL;
    const previousNotifications = { ...config.NOTIFICATIONS };
    const applicationId = randomUUID();
    const from = 'Quill Apartments <notifications@example.test>';
    const previousKey = config.PAYMENT.PAYSTACK.SECRET_KEY;
    config.DB.URL = url.toString();
    config.PAYMENT.PAYSTACK.SECRET_KEY = 'synthetic-test-key';
    const { db, closeDb } = await import('../db');
    const tasks = await import('../lib/workers/tasks');
    const { createTaskProducer, dispatchTasks } =
      await import('../lib/workers/producer');
    const producer = createTaskProducer(redisUrl, `quill-test-${randomUUID()}`);
    const { createPaystackProvider } =
      await import('../lib/payments/providers/paystack');
    const { registerPaymentProvider } = await import('../lib/payments/factory');
    const taskJob = (task: { id: string; generation: number }) => ({
      taskId: task.id,
      generation: task.generation,
      payloadVersion: 1 as const,
    });
    const queryTask = async (id: string) =>
      (
        await pool.query('SELECT * FROM background_tasks WHERE record_id=$1', [
          id,
        ])
      ).rows[0];
    const notification = async (status = 'queued') => {
      const id = randomUUID();
      await pool.query(
        'INSERT INTO notification_logs(id,channel,recipient,template_key,variables,status) VALUES($1,\'email\',\'synthetic@example.test\',\'recipient_test_alert\',\'{"recipient":"synthetic@example.test","staff_name":"Test Staff","timestamp":"2026-12-09T00:00:00Z"}\',$2)',
        [id, status],
      );
      return id;
    };
    let responseStatus = 202;
    let posts = 0;
    const seen = new Set<string>();
    let remoteStatus: 'queued' | 'sent' | 'failed' = 'sent';
    const requests = new Map<string, Record<string, unknown>>();
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const isGet = req.method === 'GET';
      const body = isGet
        ? requests.get(req.url!.split('/').at(-1)!)!
        : JSON.parse(Buffer.concat(chunks).toString());
      if (!isGet) {
        posts++;
        seen.add(body.request_id);
        const previous = requests.get(body.request_id);
        if (!previous && body.from === undefined) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(
            JSON.stringify({
              message: 'from is required for email notifications',
            }),
          );
        }
        if (previous)
          assert.deepEqual(
            body,
            previous,
            'An automatic retry must reuse the exact payload',
          );
        requests.set(body.request_id, body);
      }
      assert.equal(req.headers['x-api-key'], 'test-delivery-key');
      res.writeHead(isGet ? 200 : responseStatus, {
        'Content-Type': 'application/json',
      });
      res.end(
        JSON.stringify({
          data: {
            notification_id: body.request_id,
            application_id: applicationId,
            request_id: body.request_id,
            notification_type: 'email',
            template_code: body.template_code,
            template_version: 1,
            status: remoteStatus,
            attempts: remoteStatus === 'queued' ? 0 : 1,
            accepted: remoteStatus === 'sent' ? 1 : 0,
            error: remoteStatus === 'failed' ? 'Synthetic SMTP failure' : null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        }),
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    Object.assign(config.NOTIFICATIONS, {
      API_URL: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
      API_KEY: 'test-delivery-key',
      APPLICATION_ID: applicationId,
      WEBHOOK_SECRET: 'test-webhook-signing-secret-longer-than-32-characters',
      FROM: from,
    });
    try {
      await migrate(drizzle(pool), { migrationsFolder: 'db/migrations' });
      await t.test(
        'transaction rollback rolls back the notification and task',
        async () => {
          const client = await pool.connect();
          const id = randomUUID();
          try {
            await client.query('BEGIN');
            await client.query(
              "INSERT INTO notification_logs(id,channel,recipient) VALUES($1,'email','test@example.test')",
              [id],
            );
            assert.equal(
              (
                await client.query(
                  'SELECT count(*) FROM background_tasks WHERE record_id=$1',
                  [id],
                )
              ).rows[0].count,
              '1',
            );
            await client.query('ROLLBACK');
            assert.equal(await queryTask(id), undefined);
          } finally {
            client.release();
          }
        },
      );
      await t.test(
        'duplicate jobs claim once; expired leases reject stale settlement',
        async () => {
          const id = await notification();
          const row = await queryTask(id);
          const first = await tasks.claimTask(taskJob(row));
          assert.ok(first);
          assert.equal(await tasks.claimTask(taskJob(row)), undefined);
          await pool.query(
            "UPDATE background_tasks SET lease_expires_at=now()-interval '1 second' WHERE id=$1",
            [row.id],
          );
          await tasks.recoverTaskLeases();
          const recovered = await queryTask(id);
          const second = await tasks.claimTask(taskJob(recovered));
          assert.ok(second);
          let staleApplied = false;
          assert.equal(
            await tasks.finishTask(first, {
              state: 'succeeded',
              apply: async () => {
                staleApplied = true;
              },
            }),
            false,
          );
          assert.equal(staleApplied, false);
          assert.equal(
            await tasks.finishTask(second, { state: 'succeeded' }),
            true,
          );
        },
      );
      await t.test(
        'a failed domain settlement rolls back task completion',
        async () => {
          const id = await notification();
          const row = await queryTask(id);
          const claim = await tasks.claimTask(taskJob(row));
          assert.ok(claim);
          await assert.rejects(
            tasks.finishTask(claim, {
              state: 'succeeded',
              apply: async (tx) => {
                await tx.execute(
                  (await import('drizzle-orm'))
                    .sql`UPDATE notification_logs SET status='sent' WHERE id=${id}`,
                );
                throw new Error('settlement failed');
              },
            }),
          );
          assert.equal((await queryTask(id)).state, 'running');
          assert.equal(
            (
              await pool.query(
                'SELECT status FROM notification_logs WHERE id=$1',
                [id],
              )
            ).rows[0].status,
            'queued',
          );
          await tasks.finishTask(claim, { state: 'succeeded' });
        },
      );
      await t.test(
        'Redis loss republishes unfinished work without resetting attempts',
        async () => {
          const id = await notification();
          await dispatchTasks(producer);
          const before = await queryTask(id);
          assert.ok(before.published_at);
          await pool.query(
            "UPDATE background_tasks SET available_at=now()-interval '61 seconds',published_at=now()-interval '61 seconds' WHERE record_id=$1",
            [id],
          );
          await dispatchTasks(producer);
          assert.equal(
            (await queryTask(id)).dispatch_version,
            before.dispatch_version,
            'healthy queued jobs must not multiply during backlog recovery',
          );
          await Promise.all(
            Object.values(producer.queues).map((queue) =>
              queue.obliterate({ force: true }),
            ),
          );
          await pool.query(
            "UPDATE background_tasks SET available_at=now()-interval '61 seconds',published_at=now()-interval '61 seconds' WHERE record_id=$1",
            [id],
          );
          await dispatchTasks(producer);
          const after = await queryTask(id);
          assert.ok(after.dispatch_version > before.dispatch_version);
          assert.equal(after.attempts, before.attempts);
          assert.ok(
            await producer.queues.notifications.getJob(
              `task-${after.id}-g${after.generation}-d${after.dispatch_version}`,
            ),
          );
        },
      );
      await t.test(
        'failed publication is recovered after the publication lease',
        async () => {
          const id = await notification();
          await dispatchTasks({
            publish: async () => {
              throw new Error('Redis unavailable');
            },
          });
          const before = await queryTask(id);
          assert.equal(before.published_at, null);
          await pool.query(
            "UPDATE background_tasks SET dispatch_expires_at=now()-interval '1 second' WHERE record_id=$1",
            [id],
          );
          await dispatchTasks(producer);
          assert.ok((await queryTask(id)).published_at);
        },
      );
      await t.test(
        'publication claims are disjoint across concurrent relays',
        async () => {
          for (let i = 0; i < 8; i++) await notification();
          const [first, second] = await Promise.all([
            tasks.claimDispatchBatch(3),
            tasks.claimDispatchBatch(3),
          ]);
          assert.equal(first.length, 3);
          assert.equal(second.length, 3);
          assert.equal(
            new Set([...first, ...second].map((task) => task.id)).size,
            6,
          );
        },
      );
      await t.test(
        'consecutive failures block poison tasks without counting normal pending results',
        async () => {
          const id = await notification();
          await pool.query(
            'UPDATE background_tasks SET attempts=40 WHERE record_id=$1',
            [id],
          );
          await tasks.executeTask(taskJob(await queryTask(id)), async () => ({
            state: 'pending',
          }));
          assert.equal((await queryTask(id)).failures, 0);
          for (let failure = 1; failure <= 10; failure++) {
            await pool.query(
              'UPDATE background_tasks SET available_at=now() WHERE record_id=$1',
              [id],
            );
            await tasks.executeTask(taskJob(await queryTask(id)), async () => {
              throw new Error('Temporary infrastructure failure');
            });
            const task = await queryTask(id);
            assert.equal(task.failures, failure);
            assert.equal(task.state, failure === 10 ? 'blocked' : 'pending');
          }
          assert.equal((await queryTask(id)).attempts, 51);
        },
      );
      await t.test(
        'late domain settlement clears blocked tasks without replaying a side effect',
        async () => {
          const id = await notification();
          await pool.query(
            "UPDATE background_tasks SET state='blocked' WHERE record_id=$1",
            [id],
          );
          await pool.query(
            "UPDATE notification_logs SET status='sent' WHERE id=$1",
            [id],
          );
          await tasks.recoverTaskLeases();
          assert.equal((await queryTask(id)).state, 'succeeded');
        },
      );
      const { prepareNotification } =
        await import('../lib/notifications/worker');
      await t.test(
        'legacy payloads add the sender only after an explicit rejection',
        async () => {
          for (const alreadyAccepted of [true, false]) {
            const id = await notification();
            const legacy = {
              request_id: id,
              notification_type: 'email',
              recipient: { email: 'synthetic@example.test' },
              template_code: 'recipient_test_alert',
              variables: { staff_name: 'Test Staff' },
            };
            await pool.query(
              'UPDATE notification_logs SET submission_payload=$2 WHERE id=$1',
              [id, legacy],
            );
            if (alreadyAccepted) requests.set(id, legacy);

            await tasks.executeTask(taskJob(await queryTask(id)), () =>
              prepareNotification(id),
            );
            if (!alreadyAccepted) {
              assert.equal((await queryTask(id)).state, 'pending');
              await pool.query(
                'UPDATE background_tasks SET available_at=now() WHERE record_id=$1',
                [id],
              );
              await tasks.executeTask(taskJob(await queryTask(id)), () =>
                prepareNotification(id),
              );
            }
            assert.equal((await queryTask(id)).state, 'succeeded');
            assert.deepEqual(
              requests.get(id),
              alreadyAccepted ? legacy : { ...legacy, from },
            );
          }
        },
      );
      await t.test(
        'unknown codes and placeholder configuration block without calling a transport',
        async () => {
          const before = posts;
          const id = await notification();
          await pool.query(
            "UPDATE notification_logs SET template_key='unknown' WHERE id=$1",
            [id],
          );
          await tasks.executeTask(taskJob(await queryTask(id)), () =>
            prepareNotification(id),
          );
          assert.equal((await queryTask(id)).state, 'blocked');
          const second = await notification();
          const originalUrl = config.NOTIFICATIONS.API_URL;
          config.NOTIFICATIONS.API_URL =
            'https://notifications.example.invalid/api/v1';
          try {
            await tasks.executeTask(taskJob(await queryTask(second)), () =>
              prepareNotification(second),
            );
            assert.equal((await queryTask(second)).state, 'blocked');
          } finally {
            config.NOTIFICATIONS.API_URL = originalUrl;
          }
          assert.equal(posts, before);
        },
      );
      await t.test(
        'accepted messages reconcile by GET without another submission',
        async () => {
          remoteStatus = 'queued';
          try {
            const id = await notification();
            const before = posts;
            await tasks.executeTask(taskJob(await queryTask(id)), () =>
              prepareNotification(id),
            );
            assert.equal(posts, before + 1);
            assert.equal(requests.get(id)?.from, from);
            assert.equal(
              (
                await pool.query(
                  'SELECT status FROM notification_logs WHERE id=$1',
                  [id],
                )
              ).rows[0].status,
              'submitted',
            );
            assert.equal((await queryTask(id)).state, 'pending');
            remoteStatus = 'sent';
            await pool.query(
              'UPDATE background_tasks SET available_at=now() WHERE record_id=$1',
              [id],
            );
            await tasks.executeTask(taskJob(await queryTask(id)), () =>
              prepareNotification(id),
            );
            assert.equal(posts, before + 1);
            assert.equal((await queryTask(id)).state, 'succeeded');
          } finally {
            remoteStatus = 'sent';
          }
        },
      );
      await t.test(
        'signed callback before submission settlement is durable and never regresses',
        async () => {
          remoteStatus = 'queued';
          try {
            const id = await notification();
            const claim = await tasks.claimTask(taskJob(await queryTask(id)));
            assert.ok(claim);
            const outcome = await prepareNotification(id);
            const { POST } =
              await import('../app/api/notifications/webhook/route');
            const now = new Date().toISOString();
            const event = {
              id: randomUUID(),
              type: 'notification.sent',
              created_at: now,
              data: {
                notification_id: id,
                application_id: applicationId,
                request_id: id,
                notification_type: 'email',
                template_code: 'recipient_test_alert',
                template_version: 1,
                status: 'sent',
                attempts: 1,
                accepted: 1,
                created_at: now,
                updated_at: now,
                error: null,
              },
            };
            const raw = JSON.stringify(event);
            const timestamp = String(Math.floor(Date.now() / 1000));
            const headers = {
              'X-Notification-Event-ID': event.id,
              'X-Notification-Timestamp': timestamp,
              'X-Notification-Signature':
                'v1=' +
                createHmac('sha256', config.NOTIFICATIONS.WEBHOOK_SECRET!)
                  .update(`${timestamp}.${raw}`)
                  .digest('hex'),
            };
            assert.equal(
              (
                await POST(
                  new Request('http://quill.test/api/notifications/webhook', {
                    method: 'POST',
                    body: raw,
                    headers,
                  }),
                )
              ).status,
              204,
            );
            assert.equal(
              (
                await POST(
                  new Request('http://quill.test/api/notifications/webhook', {
                    method: 'POST',
                    body: raw,
                    headers,
                  }),
                )
              ).status,
              204,
            );
            assert.equal(
              (
                await POST(
                  new Request('http://quill.test/api/notifications/webhook', {
                    method: 'POST',
                    body: raw + ' ',
                    headers,
                  }),
                )
              ).status,
              401,
            );
            await tasks.finishTask(claim, outcome);
            assert.equal(
              (
                await pool.query(
                  'SELECT status FROM notification_logs WHERE id=$1',
                  [id],
                )
              ).rows[0].status,
              'sent',
            );
            assert.equal(
              (
                await pool.query(
                  'SELECT count(*)::int count FROM notification_events WHERE notification_id=$1',
                  [id],
                )
              ).rows[0].count,
              1,
            );
            await tasks.recoverTaskLeases();
            assert.equal((await queryTask(id)).state, 'succeeded');
          } finally {
            remoteStatus = 'sent';
          }
        },
      );
      await t.test(
        'explicit resend after terminal service failure has a new identity and deduplicates double clicks',
        async () => {
          remoteStatus = 'failed';
          try {
            const id = await notification();
            await tasks.executeTask(taskJob(await queryTask(id)), () =>
              prepareNotification(id),
            );
            const { queueNotificationLogRetry } =
              await import('../lib/db/repositories/notifications.repo');
            const [first, duplicate] = await Promise.all([
              queueNotificationLogRetry(id),
              queueNotificationLogRetry(id),
            ]);
            assert.ok(first);
            assert.ok(duplicate);
            assert.notEqual(first.id, id);
            assert.equal(first.id, duplicate.id);
            remoteStatus = 'sent';
            await tasks.executeTask(taskJob(await queryTask(first.id)), () =>
              prepareNotification(first.id),
            );
            assert.equal((await queryTask(first.id)).state, 'succeeded');
            assert.equal(
              (
                await pool.query(
                  'SELECT status FROM notification_logs WHERE id=$1',
                  [id],
                )
              ).rows[0].status,
              'failed',
            );
          } finally {
            remoteStatus = 'sent';
          }
        },
      );
      await t.test(
        'admin retry increments generation and delivers despite old jobs',
        async () => {
          responseStatus = 400;
          const id = await notification();
          const row = await queryTask(id);
          await tasks.executeTask(taskJob(row), (task) =>
            prepareNotification(task.recordId),
          );
          assert.equal((await queryTask(id)).state, 'dead');
          const { queueNotificationLogRetry } =
            await import('../lib/db/repositories/notifications.repo');
          assert.ok(await queueNotificationLogRetry(id));
          const retried = await queryTask(id);
          assert.ok(retried.generation > row.generation);
          responseStatus = 202;
          await tasks.executeTask(taskJob(retried), (task) =>
            prepareNotification(task.recordId),
          );
          assert.equal((await queryTask(id)).state, 'succeeded');
          assert.equal(
            (
              await pool.query(
                'SELECT attempts,status FROM notification_logs WHERE id=$1',
                [id],
              )
            ).rows[0].attempts,
            1,
          );
        },
      );
      await t.test(
        'receiver acceptance before a crash reuses the immutable delivery identity',
        async () => {
          const id = await notification();
          const row = await queryTask(id);
          const claim = await tasks.claimTask(taskJob(row));
          assert.ok(claim);
          const before = posts;
          await prepareNotification(id); // Receiver accepted; simulate crash before apply/finish.
          assert.equal(posts, before + 1);
          await pool.query(
            "UPDATE notification_logs SET variables=jsonb_set(variables,'{staff_name}', '\"Changed after submission\"') WHERE id=$1",
            [id],
          );
          await pool.query(
            "UPDATE background_tasks SET lease_expires_at=now()-interval '1 second' WHERE record_id=$1",
            [id],
          );
          await pool.query(
            "UPDATE notification_logs SET last_attempt_at=now()-interval '6 minutes' WHERE id=$1",
            [id],
          );
          await tasks.recoverTaskLeases();
          await tasks.executeTask(taskJob(await queryTask(id)), () =>
            prepareNotification(id),
          );
          assert.equal(posts, before + 2);
          assert.ok(seen.has(id));
          assert.equal((await queryTask(id)).state, 'succeeded');
        },
      );
      const typeId = randomUUID(),
        roomId = randomUUID(),
        reservationId = randomUUID();
      await pool.query(
        'INSERT INTO room_types(id,name,slug) VALUES($1::uuid,$1::text,$1::text)',
        [typeId],
      );
      await pool.query(
        "INSERT INTO rooms(id,room_type_id,room_number) VALUES($1,$2,'TASK-TEST')",
        [roomId, typeId],
      );
      await pool.query(
        "INSERT INTO reservations(id,reference,room_id,room_type_id,guest_name,guest_phone,guest_email_missing,check_in,check_out,nights,status) VALUES($1,'TASK-TEST',$2,$3,'Synthetic Guest','12345678',true,'2028-01-01','2028-01-02',1,'confirmed')",
        [reservationId, roomId, typeId],
      );
      await t.test(
        'pending payment retries do not starve newly due verification tasks',
        async () => {
          const checked: string[] = [];
          registerPaymentProvider('paystack', () => ({
            ...createPaystackProvider(),
            verifyTransaction: async (reference) => {
              checked.push(reference);
              return { status: 'pending', currency: 'NGN', amountMinor: 1000 };
            },
          }));
          for (let i = 0; i < 8; i++)
            await pool.query(
              "INSERT INTO payments(reservation_id,reference,provider,amount_minor) VALUES($1,$2,'paystack',1000)",
              [reservationId, `verify-${i}`],
            );
          const { preparePaymentVerification } =
            await import('../lib/booking/lifecycle');
          await pool.query(
            "UPDATE background_tasks SET available_at=CASE WHEN kind='payment' THEN now() ELSE now()+interval '1 day' END WHERE state='pending'",
          );
          for (let batch = 0; batch < 2; batch++) {
            const due = await tasks.claimDispatchBatch(5);
            assert.ok(due.every((task) => task.kind === 'payment'));
            for (const task of due) {
              await tasks.executeTask(
                taskJob(task),
                (task) => preparePaymentVerification(task.recordId),
                'payment',
              );
            }
          }
          assert.equal(new Set(checked).size, 8);
        },
      );
      await t.test(
        'refund response loss reconciles the same reference without another POST',
        async () => {
          const original = (
            await pool.query(
              "INSERT INTO payments(reservation_id,reference,provider,amount_minor,status) VALUES($1,'original-paid','paystack',1000,'paid') RETURNING id",
              [reservationId],
            )
          ).rows[0].id;
          const refund = (
            await pool.query(
              "INSERT INTO payments(reservation_id,reference,provider,type,amount_minor,refund_of_payment_id) VALUES($1,'refund-stable','paystack','refund',100,$2) RETURNING id",
              [reservationId, original],
            )
          ).rows[0].id;
          let refundPosts = 0;
          const result = {
            id: 'provider-stable',
            reference: 'refund-stable',
            currency: 'NGN',
            amountMinor: 100,
            status: 'processed' as const,
          };
          registerPaymentProvider('paystack', () => ({
            ...createPaystackProvider(),
            refund: async () => {
              refundPosts++;
              throw new Error('Response lost after acceptance');
            },
            verifyRefund: async (reference) => {
              assert.equal(reference, 'refund-stable');
              return result;
            },
          }));
          const { prepareProviderRefund } =
            await import('../lib/payments/refund-worker');
          await tasks.executeTask(taskJob(await queryTask(refund)), () =>
            prepareProviderRefund(refund),
          );
          assert.equal(refundPosts, 1);
          await pool.query(
            'UPDATE background_tasks SET available_at=now() WHERE record_id=$1',
            [refund],
          );
          await pool.query(
            'UPDATE payments SET refund_claimed_at=NULL WHERE id=$1',
            [refund],
          );
          await tasks.executeTask(taskJob(await queryTask(refund)), () =>
            prepareProviderRefund(refund),
          );
          assert.equal(refundPosts, 1);
          assert.equal(
            (
              await pool.query('SELECT status FROM payments WHERE id=$1', [
                refund,
              ])
            ).rows[0].status,
            'paid',
          );
          assert.equal((await queryTask(refund)).state, 'succeeded');
        },
      );
      await t.test(
        'extended holds invalidate old delayed expiry generations',
        async () => {
          await pool.query(
            "UPDATE reservations SET hold_expires_at=now()+interval '10 minutes' WHERE id=$1",
            [reservationId],
          );
          const first = await queryTask(reservationId);
          await pool.query(
            "UPDATE reservations SET hold_expires_at=now()+interval '20 minutes' WHERE id=$1",
            [reservationId],
          );
          const second = await queryTask(reservationId);
          assert.ok(second.generation > first.generation);
          assert.equal(await tasks.claimTask(taskJob(first)), undefined);
        },
      );
      await t.test(
        'a due unpaid hold expires through its single-record task',
        async () => {
          const id = randomUUID();
          await pool.query(
            "INSERT INTO reservations(id,reference,room_id,room_type_id,guest_name,guest_phone,guest_email_missing,check_in,check_out,nights,status,hold_expires_at) VALUES($1,'TASK-EXPIRY',$2,$3,'Synthetic Guest','12345678',true,'2028-02-01','2028-02-02',1,'pending',now()-interval '1 second')",
            [id, roomId, typeId],
          );
          const { prepareExpiry } = await import('../lib/booking/lifecycle');
          await tasks.executeTask(taskJob(await queryTask(id)), () =>
            prepareExpiry('hold-expiry', id),
          );
          assert.equal(
            (
              await pool.query('SELECT status FROM reservations WHERE id=$1', [
                id,
              ])
            ).rows[0].status,
            'expired',
          );
          assert.equal((await queryTask(id)).state, 'succeeded');
        },
      );
      await t.test(
        'real relay and consumers deliver committed notifications promptly',
        async () => {
          const { runQueueWorkers } = await import('../lib/workers/queue');
          const { taskHandlers } = await import('../lib/workers/handlers');
          const controller = new AbortController();
          const runner = runQueueWorkers({
            healthPort: 0,
            signal: controller.signal,
            intervalMs: 60_000,
            url: redisUrl,
            prefix: producer.queues.notifications.opts.prefix,
            handlers: taskHandlers,
            relay: async (producer) => {
              await tasks.recoverTaskLeases();
              await dispatchTasks(producer);
            },
            checkDatabase: async () => {
              await db.execute((await import('drizzle-orm')).sql`SELECT 1`);
            },
          });
          try {
            const id = await notification();
            await waitFor(
              async () => (await queryTask(id)).state === 'succeeded',
            );
            assert.ok(seen.has(id));
          } finally {
            controller.abort();
            await runner;
          }
        },
      );
    } finally {
      registerPaymentProvider('paystack', createPaystackProvider);
      await Promise.allSettled(
        Object.values(producer.queues).map((queue) =>
          queue.obliterate({ force: true }),
        ),
      );
      await producer.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDb();
      await pool.end();
      config.DB.URL = previousDb;
      Object.assign(config.NOTIFICATIONS, previousNotifications);
      config.PAYMENT.PAYSTACK.SECRET_KEY = previousKey;
      await admin.query(`DROP DATABASE "${name}"`);
      await admin.end();
    }
  },
);
