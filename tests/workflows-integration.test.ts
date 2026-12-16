import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

import { testConfig } from '@/config/testing';

import { startIsolatedApp, unusedPort } from './support/isolated-app';

test(
  'isolated booking, payment, authorization and recovery workflows',
  { timeout: 360_000 },
  async (t) => {
    const source = testConfig.REMEDIATION_TEST_DATABASE_URL;
    if (!source)
      return t.skip(
        'Requires an explicitly supplied disposable local PostgreSQL database',
      );
    const url = new URL(source);
    assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
    assert.match(url.pathname, /test|remediation|integrity/);
    const admin = new Client({ connectionString: source });
    await admin.connect();
    const name = `quill_test_${randomUUID().replaceAll('-', '')}`;
    await admin.query(`CREATE DATABASE "${name}"`);
    url.pathname = `/${name}`;
    const databaseUrl = url.toString();
    const port = await unusedPort();
    const base = `http://127.0.0.1:${port}`;
    const secret = 'synthetic-local-provider-secret';
    const providerRefunds = new Map<string, Record<string, unknown>>();
    let refundPosts = 0;
    let deliveryFails = true;
    let stallInitialize = false;
    const provider = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = chunks.length
        ? JSON.parse(Buffer.concat(chunks).toString())
        : {};
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/notifications/send') {
        res.statusCode = deliveryFails ? 503 : 202;
        return res.end(
          JSON.stringify({
            data: {
              notification_id: body.request_id,
              application_id: '11111111-1111-4111-8111-111111111111',
              request_id: body.request_id,
              notification_type: 'email',
              template_code: body.template_code,
              template_version: 1,
              status: 'sent',
              attempts: 1,
              accepted: 1,
              error: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          }),
        );
      }
      if (req.url?.startsWith('/refund?reference=') && req.method === 'GET') {
        const data = providerRefunds.get(
          new URL(req.url, 'http://local').searchParams.get('reference')!,
        );
        res.statusCode = 200;
        return res.end(
          JSON.stringify({ status: true, data: data ? [data] : [] }),
        );
      }
      if (req.url === '/refund' && req.method === 'POST') {
        refundPosts++;
        const data = {
          id: `provider-${body.reference}`,
          refund_reference: body.reference,
          amount: body.amount,
          currency: body.currency,
          status: 'pending',
        };
        providerRefunds.set(body.reference, data);
        // Emulates provider acceptance followed by a lost response / process crash.
        return req.socket.destroy();
      }
      if (req.url === '/transaction/initialize' && stallInitialize) return;
      if (req.url === '/transaction/initialize')
        return res.end(
          JSON.stringify({
            status: true,
            data: {
              authorization_url: `${base}/booking/confirmation?reference=${body.reference}`,
            },
          }),
        );
      res.statusCode = 503;
      res.end('{}');
    });
    await new Promise<void>((resolve) =>
      provider.listen(0, '127.0.0.1', resolve),
    );
    const providerUrl = `http://127.0.0.1:${(provider.address() as { port: number }).port}`;
    const env = {
      DATABASE_URL: databaseUrl,
      NEXT_PUBLIC_SITE_URL: base,
      BOOKING_COOKIE_SECRET: 'synthetic-booking-secret-minimum-32-characters',
      AUTH_SECRET: 'synthetic-auth-secret-minimum-32-characters',
      ADMIN_CSRF_SECRET: 'synthetic-csrf-secret-minimum-32-characters',
      ADMIN_MFA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
      PAYMENT_PAYSTACK_SECRET_KEY: secret,
      PAYMENT_PAYSTACK_BASE_URL: providerUrl,
      PAYMENT_PROVIDER: 'paystack',
      NOTIFICATION_API_URL: providerUrl,
      NOTIFICATION_API_KEY: 'synthetic-delivery-key',
      NOTIFICATION_APPLICATION_ID: '11111111-1111-4111-8111-111111111111',
      NOTIFICATION_WEBHOOK_SECRET:
        'test-webhook-signing-secret-longer-than-32-characters',
      NOTIFICATION_FROM: 'Quill Apartments <notifications@example.test>',
      STORAGE_PROVIDER: 'local',
      OWNER_EMAIL: 'owner@example.test',
      OWNER_PASSWORD: 'Synthetic-Owner-Password42!',
    };
    Object.assign(process.env, env);
    const pool = new Pool({ connectionString: databaseUrl });
    let app: Awaited<ReturnType<typeof startIsolatedApp>> | undefined;
    const { closeDb, db } = await import('../db');
    try {
      await migrate(drizzle(pool), { migrationsFolder: 'db/migrations' });
      const { runBootstrap } = await import('../scripts/seed/lib/bootstrap');
      await db.transaction((tx) =>
        runBootstrap({ executor: tx, now: new Date() }),
      );
      await pool.query(
        `UPDATE hotel_settings SET max_advance_booking_days=365, free_cancellation_hours=48, min_nights=1, allow_online_payment=true, confirmation_mode_default='instant', cancellation_policy_type='moderate', manage_settings='{"paymentMode":"full"}'::jsonb`,
      );
      const type = randomUUID(),
        room = randomUUID();
      await pool.query(
        "INSERT INTO room_types(id,name,slug,base_price_minor,max_children,max_occupancy) VALUES($1,'Workflow Suite','workflow-suite',100000,1,3)",
        [type],
      );
      await pool.query(
        "INSERT INTO rooms(id,room_type_id,room_number) VALUES($1,$2,'TEST-1')",
        [room, type],
      );
      app = await startIsolatedApp(env, port);
      const store = await import('../lib/booking/store');
      const { reservationCommand } = await import('../lib/db/transaction');
      const { requestReservationRefund } =
        await import('../lib/reservations/refund-allocation');
      const { settleProviderRefund } = await import('../lib/payments/refunds');
      const { prepareProviderRefund } =
        await import('../lib/payments/refund-worker');
      const { prepareNotification } =
        await import('../lib/notifications/worker');
      const { executeTask } = await import('../lib/workers/tasks');
      const executeRecordTask = async (
        kind: 'notification' | 'refund',
        recordId: string,
      ) => {
        const task = (
          await pool.query(
            'SELECT id,generation FROM background_tasks WHERE kind=$1 AND record_id=$2',
            [kind, recordId],
          )
        ).rows[0];
        assert.ok(task, 'business write must create its durable task');
        await executeTask(
          { taskId: task.id, generation: task.generation, payloadVersion: 1 },
          (task) =>
            kind === 'notification'
              ? prepareNotification(task.recordId)
              : prepareProviderRefund(task.recordId),
          kind,
        );
        return (
          await pool.query('SELECT state FROM background_tasks WHERE id=$1', [
            task.id,
          ])
        ).rows[0].state;
      };
      const { eq } = await import('drizzle-orm');
      const { payments } = await import('../db/schema');
      const future = (days: number) =>
        new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
      let ip = 1;
      class Guest {
        cookies = new Map<string, string>();
        csrf = '';
        async request(
          route: string,
          body?: unknown,
          extra: Record<string, string> = {},
        ) {
          const response = await fetch(base + route, {
            method: body === undefined ? 'GET' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
              origin: base,
              'x-forwarded-for': `127.1.0.${(ip++ % 250) + 1}`,
              ...(this.csrf ? { 'x-csrf-token': this.csrf } : {}),
              ...extra,
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          for (const cookie of response.headers.getSetCookie()) {
            const [k, ...v] = cookie.split(';')[0].split('=');
            this.cookies.set(k, v.join('='));
          }
          const json = await response.json();
          return { status: response.status, data: json.data, json };
        }
      }
      const stay = (offset: number, nights = 2) => ({
        room: 'workflow-suite',
        checkIn: future(offset),
        checkOut: future(offset + nights),
        adults: 1,
        children: 0,
        extraBed: false,
        extras: [] as Array<{ id: string; quantity: number }>,
      });
      const guest = {
        fullName: 'Workflow Guest',
        email: 'guest@example.test',
        phone: '+2348012345678',
        country: 'NG',
        arrivalTime: '14-16',
        specialRequests: '',
      };
      async function payload(offset: number, nights = 2) {
        const quote = await new Guest().request(
          '/api/quote',
          stay(offset, nights),
        );
        assert.equal(quote.status, 200, JSON.stringify(quote.json));
        assert.equal(quote.data.status, 'ok', JSON.stringify(quote.json));
        return {
          ...stay(offset, nights),
          guest,
          termsAccepted: true,
          expectedTotalMinor: quote.data.breakdown.totalMinor,
          idempotencyKey: randomUUID(),
        };
      }
      async function booking(offset: number) {
        const client = new Guest();
        const input = await payload(offset);
        const result = await client.request('/api/reservations', input);
        assert.equal(result.status, 201, JSON.stringify(result.json));
        return { client, input, reference: result.data.reference as string };
      }
      async function payment(reference: string, amount = 200000, paid = false) {
        const row = await store.loadStoredReservation(reference);
        assert.ok(row);
        const ref = randomUUID().slice(0, 20);
        await pool.query(
          "INSERT INTO payments(reservation_id,reference,provider,type,status,amount_minor,currency) VALUES($1,$2,'paystack','full',$3,$4,'NGN')",
          [row.id, ref, paid ? 'paid' : 'pending', amount],
        );
        return ref;
      }
      async function settle(ref: string, amount = 200000, currency = 'NGN') {
        return store.completeOnlinePayment({
          provider: 'paystack',
          reference: ref,
          amountMinor: amount,
          currency,
          payload: { source: 'local-test' },
        });
      }
      async function manage(b: Awaited<ReturnType<typeof booking>>) {
        const result = await b.client.request('/api/reservations/verify', {
          reference: b.reference,
          email: guest.email,
          scope: 'manage',
        });
        assert.equal(result.status, 200, JSON.stringify(result.json));
        b.client.csrf = result.data.manage.csrfToken;
      }
      async function refundRows(reference: string) {
        return (
          await pool.query(
            "SELECT p.* FROM payments p JOIN reservations r ON r.id=p.reservation_id WHERE r.reference=$1 AND p.type='refund'",
            [reference],
          )
        ).rows;
      }
      let main: Awaited<ReturnType<typeof booking>>;
      await t.test(
        'Home reflects publication status in server-rendered HTML and accepts image edits',
        async () => {
          const { chromium, expect } = await import('@playwright/test');
          const { createAccessToken } = await import('../lib/auth/tokens');
          const { createCsrfToken } = await import('../lib/http/csrf');
          const { COOKIE_NAMES } = await import('../lib/cookies/constants');
          const { createSession } =
            await import('../lib/db/repositories/staff.repo');
          const { default: sharp } = await import('sharp');
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const session = await createSession({
            staffUserId: owner,
            sessionTokenHash: randomUUID(),
            expiresAt: new Date(Date.now() + 600_000),
            stepUpVerifiedAt: new Date(),
          });
          const csrf = createCsrfToken();
          const browser = await chromium.launch({ headless: true });
          try {
            const page = await browser.newPage();
            await page.context().addCookies([
              {
                name: COOKIE_NAMES.ADMIN_ACCESS,
                value: createAccessToken(
                  { sub: owner, sid: session.id, role: 'owner' },
                  600,
                ),
                url: base,
              },
              { name: COOKIE_NAMES.ADMIN_CSRF, value: csrf, url: base },
            ]);
            await page.goto(base + '/admin/content/pages/home', {
              waitUntil: 'domcontentloaded',
              timeout: 120_000,
            });
            const publish = page.getByRole('switch', {
              name: 'Publish Status',
            });
            await expect(publish).toBeEnabled({ timeout: 25_000 });
            await expect(publish).not.toBeChecked();
            await expect(
              page.getByText(
                'Draft content stays private until you publish it.',
              ),
            ).toBeVisible();

            const photo = await sharp({
              create: {
                width: 1200,
                height: 600,
                channels: 3,
                background: '#234234',
              },
            })
              .png()
              .toBuffer();
            const uploaded = page.waitForResponse(
              (response) =>
                response
                  .url()
                  .endsWith('/api/admin/uploads/brand?scope=page') &&
                response.request().method() === 'POST',
            );
            await page.locator('input[type=file]').first().setInputFiles({
              name: 'hero.png',
              mimeType: 'image/png',
              buffer: photo,
            });
            const response = await uploaded;
            assert.equal(response.status(), 200, await response.text());
            const photoUrl = (await response.json()).data.url as string;
            assert.match(photoUrl, /^\/uploads\/brand\/page-.*\.webp$/);
            assert.equal((await fetch(base + photoUrl)).status, 200);
            await expect(
              page.getByLabel('Hero image', { exact: true }),
            ).toHaveValue(photoUrl);
            await page
              .getByLabel('Hero image alt text', { exact: true })
              .fill('Courtyard at dusk');
            await page
              .getByLabel('Social sharing image', { exact: true })
              .fill(photoUrl);
            await publish.click();
            const saved = page.waitForResponse(
              (response) =>
                response.url().endsWith('/api/admin/content/pages/home') &&
                response.request().method() === 'PATCH',
            );
            await page
              .getByRole('button', { name: 'Save changes' })
              .last()
              .click();
            assert.equal((await saved).status(), 200);
            await expect(publish).toBeChecked();
            await expect(publish).toBeEnabled();
            const live = await fetch(base).then((response) => response.text());
            assert.match(live, /Courtyard at dusk/);
            assert.ok(live.includes(photoUrl));

            const version = (
              await (
                await page.request.get(base + '/api/admin/content/pages/home')
              ).json()
            ).data.updatedAt;
            const setPublication = (
              status: 'draft' | 'published',
              expectedVersion: string,
            ) =>
              page.request.patch(base + '/api/admin/content/pages/home', {
                headers: { origin: base, 'x-csrf-token': csrf },
                data: {
                  title: 'Home',
                  status,
                  bodyMarkdown: '',
                  expectedVersion,
                },
              });
            const unpublished = await setPublication('draft', version);
            assert.equal(unpublished.status(), 200, await unpublished.text());
            const draft = await fetch(base).then((response) => response.text());
            assert.match(draft, /isn.t published yet/);
            assert.match(draft, /noindex/);
            assert.doesNotMatch(draft, /Courtyard at dusk/);
            const republished = await setPublication(
              'published',
              (await unpublished.json()).data.updatedAt,
            );
            assert.equal(republished.status(), 200, await republished.text());
            const restored = await fetch(base).then((response) =>
              response.text(),
            );
            assert.match(restored, /Courtyard at dusk/);
            assert.doesNotMatch(restored, /isn.t published yet/);

            const headers = {
              origin: base,
              'x-csrf-token': csrf,
              'x-forwarded-for': '192.0.2.10, 192.0.2.20',
            };
            const inventory = await page.request.post(
              base + '/api/admin/room-types',
              {
                headers,
                data: {
                  name: 'Audit example room',
                  slug: 'audit-example-room',
                  basePriceMinor: 4000000,
                  isActive: false,
                },
              },
            );
            assert.equal(inventory.status(), 200, await inventory.text());
            const roomTypeId = (await inventory.json()).data.id;
            const {
              rows: [audit],
            } = await pool.query(
              'SELECT host(ip_address) AS ip FROM audit_logs WHERE entity_id = $1',
              [roomTypeId],
            );
            assert.equal(audit.ip, '192.0.2.10');
          } finally {
            await browser.close();
          }
        },
      );

      await t.test('Meta Pixel loads only after guest consent', async () => {
        const { chromium, expect } = await import('@playwright/test');
        const initial = await pool.query(
          'SELECT analytics FROM hotel_settings',
        );
        await pool.query('UPDATE hotel_settings SET analytics = $1', [
          { provider: 'none', measurementId: null, metaPixelId: '123456789' },
        ]);
        const browser = await chromium.launch({ headless: true });
        try {
          const page = await browser.newPage();
          let loads = 0;
          await page.route('https://connect.facebook.net/**', async (route) => {
            loads++;
            await route.fulfill({
              body: '',
              contentType: 'application/javascript',
            });
          });
          await page.goto(base, {
            waitUntil: 'domcontentloaded',
            timeout: 120_000,
          });
          const accept = page.getByRole('button', {
            name: 'Accept',
            exact: true,
          });
          await expect(accept).toBeVisible();
          assert.equal(loads, 0);
          await expect(async () => {
            const consent = await page.evaluate(() =>
              localStorage.getItem('quill-consent'),
            );
            if (consent !== 'granted') {
              await accept.click({ timeout: 2000 });
              assert.equal(
                await page.evaluate(() =>
                  localStorage.getItem('quill-consent'),
                ),
                'granted',
              );
            }
          }).toPass({ timeout: 20_000 });
          await expect.poll(() => loads, { timeout: 15_000 }).toBe(1);
        } finally {
          await browser.close();
          await pool.query('UPDATE hotel_settings SET analytics = $1', [
            initial.rows[0].analytics,
          ]);
        }
      });

      await t.test(
        'successful booking creation and immutable server pricing',
        async () => {
          main = await booking(30);
          const r = await store.loadStoredReservation(main.reference);
          assert.ok(r);
          assert.equal(r.totals.totalMinor, main.input.expectedTotalMinor);
          assert.ok(r.snapshot.policy);
        },
      );
      await t.test('duplicate submission replays one reservation', async () => {
        const replay = await new Guest().request(
          '/api/reservations',
          main.input,
        );
        assert.equal(replay.data.reference, main.reference);
        assert.equal(
          (await pool.query('SELECT count(*)::int n FROM reservations')).rows[0]
            .n,
          1,
        );
      });
      await t.test('unavailable and overlapping stay is rejected', async () => {
        const result = await new Guest().request('/api/quote', stay(31));
        assert.equal(result.data.status, 'unavailable');
      });
      await t.test(
        'invalid and impossible calendar ranges rejected',
        async () => {
          assert.equal(
            (
              await new Guest().request('/api/quote', {
                ...stay(20),
                checkIn: '2027-02-31',
              })
            ).status,
            422,
          );
          const result = await new Guest().request('/api/quote', {
            ...stay(20),
            checkOut: future(19),
          });
          assert.equal(result.data.status, 'invalid');
        },
      );
      await t.test('price manipulation cannot persist a booking', async () => {
        const p = await payload(40);
        const result = await new Guest().request('/api/reservations', {
          ...p,
          expectedTotalMinor: 1,
        });
        assert.equal(result.status, 409);
      });
      await t.test(
        'concurrent requests beyond capacity admit exactly one',
        async () => {
          const p = await payload(45);
          const results = await Promise.all(
            [new Guest(), new Guest()].map((c) =>
              c.request('/api/reservations', {
                ...p,
                idempotencyKey: randomUUID(),
              }),
            ),
          );
          assert.equal(
            results.filter((r) => r.status === 201).length,
            1,
            JSON.stringify(results),
          );
          assert.equal(results.filter((r) => r.status === 409).length, 1);
        },
      );
      await t.test(
        'another guest cannot read or cancel a booking',
        async () => {
          const other = new Guest();
          assert.equal(
            (
              await other.request(
                `/api/reservations/${main.reference}/cancel`,
                {
                  idempotencyKey: randomUUID(),
                  expectedRefundMinor: 0,
                  acknowledged: true,
                },
              )
            ).status,
            401,
          );
          assert.equal(
            (
              await other.request('/api/reservations/verify', {
                reference: main.reference,
                email: 'other@example.test',
                scope: 'manage',
              })
            ).status,
            401,
          );
        },
      );
      await t.test(
        'amount and currency mismatch cannot confirm unpaid booking',
        async () => {
          const ref = await payment(main.reference);
          assert.equal((await settle(ref, 1)).ok, false);
          assert.equal((await settle(ref, 200000, 'USD')).ok, false);
          assert.equal(
            (await store.loadStoredReservation(main.reference))?.paidMinor,
            0,
          );
        },
      );
      await t.test(
        'failed payment leaves financial ledger unpaid',
        async () => {
          const b = await booking(50);
          const ref = await payment(b.reference);
          assert.equal(
            await store.failOnlinePayment({
              provider: 'paystack',
              reference: ref,
              payload: {},
            }),
            true,
          );
          assert.equal(
            (await store.loadStoredReservation(b.reference))?.paidMinor,
            0,
          );
        },
      );
      await t.test(
        'simultaneous verified callbacks confirm and collect once',
        async () => {
          const rows = await pool.query(
            'SELECT p.reference FROM payments p JOIN reservations r ON r.id=p.reservation_id WHERE r.reference=$1',
            [main.reference],
          );
          const ref = rows.rows[0].reference;
          const results = await Promise.all([settle(ref), settle(ref)]);
          assert.ok(results.every((r) => r.ok));
          assert.equal(
            (await store.loadStoredReservation(main.reference))?.paidMinor,
            200000,
          );
        },
      );
      await t.test(
        'a desk receipt reduces the remaining installment and a delayed full charge returns only the surplus',
        async () => {
          const b = await booking(52);
          const ref = await payment(b.reference);
          const row = await store.loadStoredReservation(b.reference);
          assert.ok(row?.version);
          const owner = (
            await pool.query("select id from staff_users where role='owner'")
          ).rows[0].id;
          const { recordAdminPayment } =
            await import('../lib/reservations/admin-commands');
          await recordAdminPayment(
            row.id,
            row.version,
            {
              method: 'cash',
              version: row.version,
              idempotencyKey: randomUUID(),
              amountMinor: 10000,
              type: 'deposit',
              reference: randomUUID().slice(0, 16),
            },
            owner,
            'owner',
          );
          await Promise.all([settle(ref), settle(ref)]);
          const refunds = await refundRows(b.reference);
          assert.equal(refunds.length, 1);
          assert.equal(Number(refunds[0].amount_minor), 10000);
          const receipts = await pool.query(
            "select variables from notification_logs where reservation_id=$1 and template_key='payment_receipt'",
            [row.id],
          );
          assert.equal(receipts.rowCount, 1);
          assert.equal(receipts.rows[0].variables.payment_reference, ref);
          assert.equal(receipts.rows[0].variables.amount, '₦2,000.00');
          assert.equal(
            (await store.loadStoredReservation(b.reference))?.paidMinor,
            210000,
          );
        },
      );
      await t.test('a delayed charge cannot reopen a no-show', async () => {
        const b = await booking(57);
        const ref = await payment(b.reference);
        await pool.query(
          "update reservations set status='no_show' where reference=$1",
          [b.reference],
        );
        await settle(ref);
        await settle(ref);
        assert.equal(
          (await store.loadStoredReservation(b.reference))?.status,
          'no_show',
        );
        assert.equal((await refundRows(b.reference)).length, 1);
      });
      await t.test(
        'checkout locks outstanding balances and preserves itemized departure decisions',
        async () => {
          const { checkOutReservation, getDashboardOccupancy } =
            await import('../lib/db/repositories/dashboard.repo');
          const owner = (
            await pool.query("select id from staff_users where role='owner'")
          ).rows[0].id;
          for (const offset of [61, 65]) {
            const b = await booking(offset);
            if (offset === 65) await settle(await payment(b.reference));
            const row = await store.loadStoredReservation(b.reference);
            assert.ok(row);
            await pool.query(
              "update reservations set status='checked_in' where id=$1",
              [row.id],
            );
            const version = (await store.loadStoredReservation(b.reference))
              ?.version;
            const credit = {
              payer: 'Company account',
              dueDate: future(90),
              reason: 'Approved invoice',
            };
            const line = { date: future(offset + 1), amountMinor: 50000 };
            const adjustment = { lines: [line], reason: 'Unused night' };
            if (offset === 61) {
              await assert.rejects(
                checkOutReservation(row.id, owner, {
                  version: new Date(0).toISOString(),
                  credit,
                }),
                /Refresh/,
              );
              await assert.rejects(
                checkOutReservation(row.id, owner, {
                  version,
                  credit: { ...credit, dueDate: '2000-01-01' },
                }),
                /due date/,
              );
              await assert.rejects(
                checkOutReservation(row.id, owner),
                /balance/,
              );
              await assert.rejects(
                checkOutReservation(row.id, owner, {
                  version,
                  credit,
                  adjustment: { ...adjustment, lines: [line, line] },
                }),
                /unused nights/,
              );
              await checkOutReservation(row.id, owner, { version, credit });
            } else
              await checkOutReservation(row.id, owner, { version, adjustment });
            const result = (
              await pool.query(
                'select status,total_minor,snapshot from reservations where id=$1',
                [row.id],
              )
            ).rows[0];
            assert.equal(result.status, 'checked_out');
            assert.equal(
              Number(result.total_minor),
              offset === 61 ? 200000 : 150000,
            );
            if (offset === 61)
              assert.equal(
                result.snapshot.departure.credit.payer,
                credit.payer,
              );
            else
              assert.equal(
                Number((await refundRows(b.reference))[0].amount_minor),
                50000,
              );
            assert.equal(
              (await getDashboardOccupancy(future(offset), 2))[0].occupied,
              0,
            );
            await assert.rejects(checkOutReservation(row.id, owner));
          }
        },
      );
      await t.test(
        'signed webhook duplicates and typed events are idempotent',
        async () => {
          const row = (
            await pool.query(
              'SELECT p.reference FROM payments p JOIN reservations r ON r.id=p.reservation_id WHERE r.reference=$1',
              [main.reference],
            )
          ).rows[0];
          const body = {
            event: 'charge.success',
            data: {
              id: 77,
              reference: row.reference,
              status: 'success',
              amount: 200000,
              currency: 'NGN',
            },
          };
          const raw = JSON.stringify(body);
          const signature = createHmac('sha512', secret)
            .update(raw)
            .digest('hex');
          for (let i = 0; i < 2; i++)
            assert.equal(
              (
                await main.client.request(
                  '/api/payments/webhook/paystack',
                  body,
                  {
                    'x-paystack-signature': signature,
                  },
                )
              ).status,
              200,
            );
          assert.equal(
            (
              await pool.query(
                "SELECT count(*)::int n FROM payment_webhook_events WHERE event_id='charge.success:77'",
              )
            ).rows[0].n,
            1,
          );
          assert.equal(
            (
              await main.client.request(
                '/api/payments/webhook/paystack',
                body,
                {
                  'x-paystack-signature': 'bad',
                },
              )
            ).status,
            401,
          );
        },
      );
      await t.test(
        'expired reservation cannot initialize payment; late charge creates one refund',
        async () => {
          const b = await booking(55);
          const ref = await payment(b.reference);
          await pool.query(
            "UPDATE reservations SET status='expired' WHERE reference=$1",
            [b.reference],
          );
          assert.equal(
            (
              await b.client.request('/api/payments/initialize', {
                reference: b.reference,
                method: 'online',
                idempotencyKey: randomUUID(),
              })
            ).status,
            410,
          );
          assert.ok((await settle(ref)).ok);
          assert.ok((await settle(ref)).already);
          assert.equal((await refundRows(b.reference)).length, 1);
          assert.equal(
            (await store.loadStoredReservation(b.reference))?.status,
            'expired',
          );
        },
      );
      await t.test(
        'failed rescheduling preserves the original valid allocation',
        async () => {
          await manage(main);
          const r = await store.loadStoredReservation(main.reference);
          assert.ok(r);
          const result = await main.client.request(
            `/api/reservations/${main.reference}/change-dates`,
            { quoteId: 'missing-quote', idempotencyKey: randomUUID() },
          );
          assert.equal(result.status, 409);
          const after = await store.loadStoredReservation(main.reference);
          assert.deepEqual(after?.stay, r.stay);
          assert.equal(
            (
              await pool.query(
                'SELECT count(*)::int n FROM room_allocations WHERE owner_id=$1',
                [r.id],
              )
            ).rows[0].n,
            1,
          );
        },
      );
      await t.test(
        'transaction rollback also removes replay claim and outbox writes',
        async () => {
          const r = await store.loadStoredReservation(main.reference);
          assert.ok(r);
          const key = randomUUID();
          await assert.rejects(
            reservationCommand(key, { action: 'fault' }, r.id, async (tx) => {
              await tx
                .update(payments)
                .set({ amountMinor: 1 })
                .where(eq(payments.reservationId, r.id));
              throw new Error('injected-write-failure');
            }),
          );
          assert.equal(
            (
              await pool.query(
                'SELECT amount_minor FROM payments WHERE reservation_id=$1',
                [r.id],
              )
            ).rows[0].amount_minor,
            200000,
          );
          assert.equal(
            (
              await pool.query(
                'SELECT count(*)::int n FROM idempotency_keys WHERE key=$1',
                [`${key}:${r.id}`],
              )
            ).rows[0].n,
            0,
          );
        },
      );
      await t.test(
        'concurrent refund commands cannot reserve more than collected',
        async () => {
          const r = await store.loadStoredReservation(main.reference);
          assert.ok(r);
          const results = await Promise.allSettled(
            [0, 1].map(() =>
              db.transaction((tx) =>
                requestReservationRefund(tx, r.id, 150000, 'race regression'),
              ),
            ),
          );
          assert.equal(
            results.filter((r) => r.status === 'fulfilled').length,
            1,
            results
              .map((r) =>
                r.status === 'rejected' ? String(r.reason) : 'fulfilled',
              )
              .join('; '),
          );
          assert.equal(
            (await refundRows(main.reference)).reduce(
              (n, r) => n + r.amount_minor,
              0,
            ),
            150000,
          );
        },
      );
      await t.test(
        'refund crash recovery reuses merchant identity and acceptance stays pending',
        async () => {
          const refund = (await refundRows(main.reference))[0];
          await executeRecordTask('refund', refund.id);
          const before = await refundRows(main.reference);
          assert.equal(before[0].status, 'pending');
          const posts = refundPosts;
          await pool.query(
            'UPDATE payments SET refund_claimed_at=NULL WHERE id=$1',
            [refund.id],
          );
          await pool.query(
            "UPDATE background_tasks SET available_at=now() WHERE kind='refund' AND record_id=$1",
            [refund.id],
          );
          await executeRecordTask('refund', refund.id);
          assert.equal(refundPosts, posts);
          assert.equal((await refundRows(main.reference))[0].status, 'pending');
        },
      );
      await t.test(
        'refund settlement validates identity, amount and currency then ignores stale replay',
        async () => {
          const p = (await refundRows(main.reference))[0];
          const result = {
            id: `provider-${p.reference}`,
            reference: p.reference,
            amountMinor: p.amount_minor,
            currency: 'NGN',
            status: 'processed' as const,
          };
          await assert.rejects(
            settleProviderRefund('paystack', { ...result, currency: 'USD' }),
          );
          await assert.rejects(
            settleProviderRefund('paystack', {
              ...result,
              id: 'conflicting-id',
            }),
          );
          assert.equal(await settleProviderRefund('paystack', result), true);
          await settleProviderRefund('paystack', {
            ...result,
            status: 'pending',
          });
          assert.equal((await refundRows(main.reference))[0].status, 'paid');
        },
      );
      await t.test(
        'cancellation subtracts existing refunds and duplicate cancellation adds no obligation',
        async () => {
          const preview = await main.client.request(
            `/api/reservations/${main.reference}/cancellation-preview`,
          );
          assert.equal(preview.status, 200, JSON.stringify(preview.json));
          assert.equal(preview.data.refundMinor, 50000);
          const body = {
            idempotencyKey: randomUUID(),
            expectedRefundMinor: 50000,
            acknowledged: true,
          };
          const response = await main.client.request(
            `/api/reservations/${main.reference}/cancel`,
            body,
          );
          assert.equal(response.status, 200, JSON.stringify(response.json));
          assert.equal(
            (
              await main.client.request(
                `/api/reservations/${main.reference}/cancel`,
                body,
              )
            ).status,
            200,
          );
          assert.equal(
            (
              await main.client.request(
                `/api/reservations/${main.reference}/cancel`,
                {
                  ...body,
                  expectedRefundMinor: 1,
                },
              )
            ).status,
            409,
          );
          assert.equal(
            (await refundRows(main.reference)).reduce(
              (n, r) => n + r.amount_minor,
              0,
            ),
            200000,
          );
        },
      );
      await t.test(
        'staff cancellation records the policy refund in Payments exactly once',
        async () => {
          const fixture = await booking(145);
          const reservation = await store.loadStoredReservation(
            fixture.reference,
          );
          assert.ok(reservation);
          const chargeId = randomUUID();
          const amount = reservation.totals.totalMinor;
          await pool.query(
            `INSERT INTO payments(id,reservation_id,reference,provider,type,status,amount_minor,currency,channel,paid_at)
             VALUES($1,$2,$3,'bank_transfer','full','paid',$4,'NGN','bank_transfer',NOW())`,
            [chargeId, reservation.id, randomUUID().slice(0, 20), amount],
          );
          const {
            rows: [confirmed],
          } = await pool.query(
            "UPDATE reservations SET status='pending', confirmation_mode='manual_approval', amount_paid_minor=$2 WHERE id=$1 RETURNING updated_at",
            [reservation.id, amount],
          );
          const { createAccessToken } = await import('../lib/auth/tokens');
          const { createCsrfToken } = await import('../lib/http/csrf');
          const { COOKIE_NAMES } = await import('../lib/cookies/constants');
          const { createSession } =
            await import('../lib/db/repositories/staff.repo');
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const session = await createSession({
            staffUserId: owner,
            sessionTokenHash: randomUUID(),
            expiresAt: new Date(Date.now() + 600_000),
            stepUpVerifiedAt: new Date(),
          });
          const staff = new Guest();
          staff.csrf = createCsrfToken();
          staff.cookies.set(COOKIE_NAMES.ADMIN_CSRF, staff.csrf);
          staff.cookies.set(
            COOKIE_NAMES.ADMIN_ACCESS,
            createAccessToken(
              { sub: owner, sid: session.id, role: 'owner' },
              600,
            ),
          );
          const route = `/api/admin/reservations/${reservation.id}`;
          const { getReservationAdminDetail, getReservationsAdminList } =
            await import('../lib/db/repositories/reservations.repo');
          const { reservationsListQuerySchema } =
            await import('../schemas/reservation.schema');
          const detail = () =>
            getReservationAdminDetail(reservation.id, future(0), {
              canViewGuestContact: true,
              canViewPayments: true,
            });
          assert.equal((await detail())?.allowedActions.decline.allowed, false);
          const declined = await staff.request(route + '/decline', {
            action: 'decline',
            reason: 'Hotel unavailable',
            version: confirmed.updated_at.toISOString(),
            idempotencyKey: randomUUID(),
          });
          assert.equal(declined.status, 400, JSON.stringify(declined.json));
          assert.match(JSON.stringify(declined.json), /unrefunded payment/i);
          assert.equal((await refundRows(fixture.reference)).length, 0);
          const unpaid = await booking(153);
          const request = (
            await pool.query(
              "UPDATE reservations SET confirmation_mode='manual_approval' WHERE reference=$1 RETURNING id, updated_at, balance_minor",
              [unpaid.reference],
            )
          ).rows[0];
          assert.ok(request.balance_minor > 0);
          const rejected = await staff.request(
            `/api/admin/reservations/${request.id}/decline`,
            {
              action: 'decline',
              reason: 'Hotel unavailable',
              version: request.updated_at.toISOString(),
              idempotencyKey: randomUUID(),
            },
          );
          assert.equal(rejected.status, 200, JSON.stringify(rejected.json));
          assert.equal(
            (
              await pool.query(
                'SELECT balance_minor FROM reservations WHERE id=$1',
                [request.id],
              )
            ).rows[0].balance_minor,
            0,
          );
          const preview = await staff.request(route + '/cancellation-preview');
          assert.equal(preview.status, 200, JSON.stringify(preview.json));
          assert.ok(preview.data.calculatedRefundMinor > 0);
          const body = {
            reason: 'hotel_maintenance',
            version: confirmed.updated_at.toISOString(),
            doNotEmailGuest: true,
            refundAmountMinor: 0,
            idempotencyKey: randomUUID(),
          };
          const stale = await staff.request(route + '/cancel', body);
          assert.equal(stale.status, 409, JSON.stringify(stale.json));
          assert.match(
            JSON.stringify(stale.json),
            /refund amount has changed/i,
          );
          assert.equal((await refundRows(fixture.reference)).length, 0);
          assert.equal(
            (await store.loadStoredReservation(fixture.reference))?.status,
            'pending_approval',
          );
          const valid = {
            ...body,
            refundAmountMinor: preview.data.calculatedRefundMinor,
            idempotencyKey: randomUUID(),
          };
          const cancelled = await staff.request(route + '/cancel', valid);
          assert.equal(cancelled.status, 200, JSON.stringify(cancelled.json));
          const replay = await staff.request(route + '/cancel', valid);
          assert.equal(replay.status, 200, JSON.stringify(replay.json));
          const rows = await refundRows(fixture.reference);
          assert.equal(rows.length, 1);
          assert.equal(rows[0].refund_of_payment_id, chargeId);
          assert.equal(rows[0].status, 'pending');
          const queue = await staff.request(
            '/api/admin/payments/manual-refunds',
          );
          assert.equal(queue.status, 200, JSON.stringify(queue.json));
          const entries = queue.data.filter(
            (entry: { reservationId: string }) =>
              entry.reservationId === reservation.id,
          );
          assert.equal(entries.length, 1);
          assert.equal(entries[0].provider, 'bank_transfer');
          assert.equal(entries[0].refundDueMinor, valid.refundAmountMinor);
          const paymentPath = `/api/admin/payments/${entries[0].id}/mark-paid-out`;
          const payout = {
            amountMinor: Math.floor(valid.refundAmountMinor / 2),
            method: 'bank_transfer',
            reference: randomUUID(),
            paidDate: new Date().toISOString().slice(0, 10),
            idempotencyKey: randomUUID(),
            doNotEmailGuest: true,
          };
          const partial = await staff.request(paymentPath, payout);
          assert.equal(partial.status, 200, JSON.stringify(partial.json));
          const retry = await staff.request(paymentPath, payout);
          assert.equal(retry.status, 200, JSON.stringify(retry.json));
          const after = await refundRows(fixture.reference);
          assert.equal(after.length, 2);
          assert.equal(
            after.find((row) => row.status === 'paid')?.amount_minor,
            payout.amountMinor,
          );
          assert.equal(
            after.find((row) => row.status === 'pending')?.amount_minor,
            valid.refundAmountMinor - payout.amountMinor,
          );
          assert.ok(
            after.every((row) => row.refund_of_payment_id === chargeId),
          );
          const partialDetail = await detail();
          assert.equal(
            partialDetail?.alerts.bankTransferPendingVerification,
            false,
          );
          assert.equal(
            partialDetail?.allowedActions.verify_bank_transfer.allowed,
            false,
          );
          const list = (filters: { paymentState?: string; filter?: string }) =>
            getReservationsAdminList(
              reservationsListQuerySchema.parse({
                q: fixture.reference,
                ...filters,
              }),
              future(0),
            );
          const deposits = await list({ paymentState: 'deposit_paid' });
          assert.equal(deposits.total, 1);
          assert.equal(deposits.rows[0].paymentState, 'deposit_paid');
          assert.equal((await list({ paymentState: 'refunded' })).total, 0);
          assert.equal((await list({ filter: 'needs_attention' })).total, 0);
          const leftover = await staff.request(
            '/api/admin/payments/manual-refunds',
          );
          const pending = leftover.data.filter(
            (entry: { reservationId: string }) =>
              entry.reservationId === reservation.id,
          );
          assert.equal(pending.length, 1);
          assert.equal(
            pending[0].refundDueMinor,
            valid.refundAmountMinor - payout.amountMinor,
          );
          const refreshed = await store.loadStoredReservation(
            fixture.reference,
          );
          assert.equal(refreshed?.refundedMinor, payout.amountMinor);
        },
      );
      await t.test(
        'settled cancelled charge is never automatically refunded a second time',
        async () => {
          const ref = (
            await pool.query(
              "SELECT p.reference FROM payments p JOIN reservations r ON r.id=p.reservation_id WHERE r.reference=$1 AND p.type!='refund'",
              [main.reference],
            )
          ).rows[0].reference;
          assert.ok((await settle(ref)).already);
          assert.equal((await refundRows(main.reference)).length, 2);
        },
      );
      await t.test(
        'administrative mutations require CSRF and authentication',
        async () => {
          const anon = new Guest();
          assert.equal(
            (await anon.request('/api/admin/reservations', {})).status,
            403,
          );
          const { createCsrfToken } = await import('../lib/http/csrf');
          const token = createCsrfToken();
          const { ADMIN_CSRF_COOKIE_NAME } =
            await import('../lib/cookies/constants');
          anon.cookies.set(ADMIN_CSRF_COOKIE_NAME, token);
          anon.csrf = token;
          assert.equal(
            (
              await anon.request(
                '/api/admin/reservations',
                {},
                { origin: 'https://other.example.test' },
              )
            ).status,
            403,
          );
          assert.equal(
            (await anon.request('/api/admin/reservations', {})).status,
            401,
          );
        },
      );
      await t.test(
        'notification outage cannot undo a successful booking and remains retryable',
        async () => {
          const rows = await pool.query(
            "SELECT * FROM notification_logs WHERE channel='email' AND reservation_id=(SELECT id FROM reservations WHERE reference=$1)",
            [main.reference],
          );
          assert.ok(rows.rows.length > 0);
          for (const row of rows.rows)
            await executeRecordTask('notification', row.id);
          assert.equal(
            (await store.loadStoredReservation(main.reference))?.status,
            'cancelled',
          );
          const queued = await pool.query(
            "SELECT id FROM notification_logs WHERE status='queued' AND id=ANY($1::uuid[])",
            [rows.rows.map((row) => row.id)],
          );
          assert.ok(queued.rows.length > 0);
          deliveryFails = false;
          for (const row of queued.rows) {
            await pool.query(
              'UPDATE notification_logs SET last_attempt_at=NULL WHERE id=$1',
              [row.id],
            );
            await pool.query(
              "UPDATE background_tasks SET available_at=now() WHERE kind='notification' AND record_id=$1",
              [row.id],
            );
            assert.equal(
              await executeRecordTask('notification', row.id),
              'succeeded',
            );
          }
        },
      );
      await t.test(
        'property child restrictions are enforced by the server',
        async () => {
          await pool.query('UPDATE hotel_settings SET children_allowed=false');
          try {
            const result = await new Guest().request('/api/quote', {
              ...stay(70),
              children: 1,
            });
            assert.equal(result.data.status, 'invalid');
          } finally {
            await pool.query('UPDATE hotel_settings SET children_allowed=true');
          }
        },
      );
      await t.test(
        'manual pay-at-hotel requires approval and is never labeled paid',
        async () => {
          await pool.query(
            `UPDATE hotel_settings SET confirmation_mode_default='manual_approval', manage_settings='{"paymentMode":"pay_at_hotel"}'::jsonb`,
          );
          try {
            const b = await booking(75);
            const r = await store.loadStoredReservation(b.reference);
            assert.ok(r);
            assert.equal(r.status, 'pending_approval');
            assert.equal(r.paidMinor, 0);
            assert.equal(store.toStatus(r).paymentStatus, 'none');
          } finally {
            await pool.query(
              `UPDATE hotel_settings SET confirmation_mode_default='instant',manage_settings='{"paymentMode":"full"}'::jsonb`,
            );
          }
        },
      );
      await t.test(
        'premature check-in and reception payment creation are rejected',
        async () => {
          const b = await booking(80);
          const ref = await payment(b.reference);
          await settle(ref);
          const r = await store.loadStoredReservation(b.reference);
          assert.ok(r);
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const { checkInReservation } =
            await import('../lib/db/repositories/dashboard.repo');
          await assert.rejects(checkInReservation(r.id, owner), /arrival/);
          const { adminCreateReservation, markReservationNoShow } =
            await import('../lib/reservations/admin-commands');
          await assert.rejects(
            markReservationNoShow(
              r.id,
              r.version!,
              {
                version: r.version!,
                idempotencyKey: randomUUID(),
                refundAmountMinor: 100,
                reason: 'Permission regression',
              },
              owner,
              'reception',
              future(80),
            ),
            /permission|permitted|authoriz|forbidden/i,
          );
          const { createReservationSchema } =
            await import('../schemas/reservation.schema');
          const input = createReservationSchema.parse({
            ...stay(85),
            roomTypeId: type,
            source: 'phone',
            noEmail: false,
            guest,
            paymentChoice: {
              mode: 'record_payment',
              amountMinor: 100,
              method: 'cash',
              reference: 'test-cash',
            },
            termsAcceptedByStaff: true,
            idempotencyKey: randomUUID(),
          });
          await assert.rejects(
            adminCreateReservation(input, owner, 'reception'),
            /permission|permitted|authoriz|forbidden/i,
          );
        },
      );
      await t.test(
        'unpaid proof holds expire consistently and restore availability',
        async () => {
          const b = await booking(90);
          const r = await store.loadStoredReservation(b.reference);
          assert.ok(r);
          const [p] = await db
            .insert(payments)
            .values({
              reservationId: r.id,
              reference: randomUUID().slice(0, 20),
              provider: 'bank_transfer',
              type: 'full',
              status: 'pending',
              amountMinor: 200000,
              currency: 'NGN',
            })
            .returning();
          await pool.query(
            "INSERT INTO payment_proofs(payment_id,storage_key,mime_type,size_bytes) VALUES($1,'test/proof.pdf','application/pdf',10)",
            [p.id],
          );
          assert.equal(
            (await store.loadStoredReservation(b.reference))?.status,
            'awaiting_verification',
          );

          await pool.query(
            "UPDATE reservations SET hold_expires_at=now()-interval '1 minute' WHERE reference=$1",
            [b.reference],
          );
          const { expireStaleHolds } = await import('../lib/booking/lifecycle');
          assert.ok((await expireStaleHolds()) > 0);
          assert.equal(
            (
              await pool.query(
                'SELECT balance_minor FROM reservations WHERE reference=$1',
                [b.reference],
              )
            ).rows[0].balance_minor,
            0,
          );
          assert.equal(
            (await store.loadStoredReservation(b.reference))?.status,
            'expired',
          );
          assert.equal(
            (await new Guest().request('/api/quote', stay(90))).data.status,
            'ok',
          );
        },
      );
      await t.test(
        'staff can verify, refund or reject transfers without reopening closed stays',
        async () => {
          const { createAccessToken } = await import('../lib/auth/tokens');
          const { createCsrfToken } = await import('../lib/http/csrf');
          const { COOKIE_NAMES } = await import('../lib/cookies/constants');
          const { createSession } =
            await import('../lib/db/repositories/staff.repo');
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const session = await createSession({
            staffUserId: owner,
            sessionTokenHash: randomUUID(),
            expiresAt: new Date(Date.now() + 600_000),
            stepUpVerifiedAt: new Date(),
          });
          const staff = new Guest();
          staff.csrf = createCsrfToken();
          staff.cookies.set(COOKIE_NAMES.ADMIN_CSRF, staff.csrf);
          staff.cookies.set(
            COOKIE_NAMES.ADMIN_ACCESS,
            createAccessToken(
              { sub: owner, sid: session.id, role: 'owner' },
              600,
            ),
          );

          for (const [offset, status] of [
            [94, 'cancelled'],
            [97, 'expired'],
          ] as const) {
            const b = await booking(offset);
            const r = await store.loadStoredReservation(b.reference);
            assert.ok(r?.version);
            await pool.query('UPDATE reservations SET status=$2 WHERE id=$1', [
              r.id,
              status,
            ]);
            const [original] = await db
              .insert(payments)
              .values({
                reservationId: r.id,
                reference: randomUUID().slice(0, 20),
                provider: 'bank_transfer',
                type: 'full',
                status: 'pending',
                amountMinor: 200000,
                currency: 'NGN',
              })
              .returning();
            await pool.query(
              "INSERT INTO payment_proofs(payment_id,storage_key,mime_type,size_bytes) VALUES($1,'test/closed-proof.pdf','application/pdf',10)",
              [original.id],
            );
            const before = await pool.query(
              'SELECT updated_at FROM reservations WHERE id=$1',
              [r.id],
            );
            const version = before.rows[0].updated_at.toISOString();
            const reservationPath = `/api/admin/reservations/${r.id}`;
            const proofPath = `${reservationPath}/payments/${original.id}/verify`;
            const reviewPath = '/api/admin/payments/reconcile';
            const neighbors = await staff.request(
              `${reservationPath}/neighbors`,
            );
            assert.equal(neighbors.status, 200, JSON.stringify(neighbors.json));
            const pendingReview = await staff.request(reviewPath, {
              paymentIds: [original.id],
            });
            assert.equal(
              pendingReview.status,
              200,
              JSON.stringify(pendingReview.json),
            );
            assert.deepEqual(pendingReview.data, {
              reconciledCount: 0,
              skippedCount: 1,
              missingCount: 0,
              unverifiedCount: 0,
            });
            const verify = await staff.request(proofPath, {
              action: 'verify',
              version,
              amountMinor: 150000,
              idempotencyKey: randomUUID(),
            });
            assert.equal(verify.status, 200, JSON.stringify(verify.json));
            assert.equal(verify.data.status, status);
            assert.equal(verify.data.amountPaidMinor, 150000);
            const collected = await pool.query(
              'SELECT status, amount_minor, recorded_by, reconciled, reconciled_by FROM payments WHERE id=$1',
              [original.id],
            );
            assert.deepEqual(collected.rows[0], {
              status: 'paid',
              amount_minor: 150000,
              recorded_by: owner,
              reconciled: false,
              reconciled_by: null,
            });
            assert.equal(
              (
                await pool.query(
                  'SELECT booking_key FROM room_allocations WHERE booking_key=$1',
                  [r.id],
                )
              ).rowCount,
              0,
            );
            assert.equal(
              (
                await pool.query(
                  "SELECT id FROM notification_logs WHERE reservation_id=$1 AND template_key='booking_confirmation'",
                  [r.id],
                )
              ).rowCount,
              0,
            );
            assert.equal(
              (
                await pool.query(
                  "SELECT id FROM payments WHERE reservation_id=$1 AND type='refund'",
                  [r.id],
                )
              ).rowCount,
              0,
            );
            const refund = await staff.request(`${reservationPath}/refunds`, {
              paymentId: original.id,
              amountMinor: 150000,
              method: 'manual_bank',
              reason: 'Synthetic proof verification regression',
              reference: randomUUID().slice(0, 20),
              version: verify.data.updatedAt,
              idempotencyKey: randomUUID(),
            });
            assert.equal(refund.status, 201, JSON.stringify(refund.json));
            assert.equal(refund.data.status, status);
            assert.equal(refund.data.amountRefundedMinor, 150000);
            const recorded = await pool.query(
              "SELECT status, refund_of_payment_id FROM payments WHERE reservation_id=$1 AND type='refund'",
              [r.id],
            );
            assert.deepEqual(recorded.rows, [
              { status: 'paid', refund_of_payment_id: original.id },
            ]);

            const [unmatched] = await db
              .insert(payments)
              .values({
                reservationId: r.id,
                reference: randomUUID().slice(0, 20),
                provider: 'bank_transfer',
                type: 'full',
                status: 'pending',
                amountMinor: 200000,
                currency: 'NGN',
              })
              .returning();
            await pool.query(
              "INSERT INTO payment_proofs(payment_id,storage_key,mime_type,size_bytes) VALUES($1,'test/unmatched.pdf','application/pdf',10)",
              [unmatched.id],
            );
            const path = `${reservationPath}/payments/${unmatched.id}`;
            const reject = {
              action: 'reject',
              version: refund.data.updatedAt,
              rejectionReason: 'No matching bank credit',
              idempotencyKey: randomUUID(),
            };
            assert.equal(
              (await staff.request(path + '/verify', reject)).status,
              422,
            );
            assert.equal(
              (
                await staff.request(path + '/reject', {
                  ...reject,
                  rejectionReason: '   ',
                  idempotencyKey: randomUUID(),
                })
              ).status,
              400,
            );
            for (let replay = 0; replay < 2; replay++) {
              const result = await staff.request(path + '/reject', reject);
              assert.equal(result.status, 200, JSON.stringify(result.json));
              assert.equal(result.data.status, status);
              assert.equal(result.data.amountPaidMinor, 150000);
              assert.equal(result.data.amountRefundedMinor, 150000);
              assert.equal(result.data.balanceMinor, 0);
            }
            assert.deepEqual(
              (
                await pool.query(
                  `SELECT status,paid_at,reconciled,
              (SELECT count(*)::int FROM audit_logs WHERE entity_id=$1::text AND action='reject_transfer' AND reason=$3) AS audits,
              (SELECT count(*)::int FROM notification_logs WHERE reservation_id=$2 AND template_key='transfer_rejected') AS emails
              FROM payments WHERE id=$1::uuid`,
                  [unmatched.id, r.id, reject.rejectionReason],
                )
              ).rows,
              [
                {
                  status: 'failed',
                  paid_at: null,
                  reconciled: false,
                  audits: 1,
                  emails: 0,
                },
              ],
            );
            assert.equal(
              (
                await staff.request(path + '/verify', {
                  action: 'verify',
                  version: reject.version,
                  idempotencyKey: randomUUID(),
                })
              ).status,
              400,
            );
          }
        },
      );
      await t.test(
        'date-change inventory is held and completion commits the selected physical room',
        async () => {
          const b = await booking(100);
          await settle(await payment(b.reference));
          await manage(b);
          const original = await store.loadStoredReservation(b.reference);
          assert.ok(original);
          let quote = await b.client.request(
            `/api/reservations/${b.reference}/change-quote`,
            {
              checkIn: future(101),
              checkOut: future(104),
            },
          );
          assert.equal(quote.data.status, 'ok', JSON.stringify(quote.json));
          await pool.query(
            "UPDATE reservations SET updated_at=updated_at + interval '1 second' WHERE id=$1",
            [original.id],
          );
          const stale = await b.client.request(
            `/api/reservations/${b.reference}/change-dates`,
            { quoteId: quote.data.quoteId, idempotencyKey: randomUUID() },
          );
          assert.equal(stale.status, 409, JSON.stringify(stale.json));
          assert.equal(
            (await store.loadStoredReservation(b.reference))?.pendingChange,
            null,
          );
          quote = await b.client.request(
            `/api/reservations/${b.reference}/change-quote`,
            {
              checkIn: future(101),
              checkOut: future(104),
            },
          );
          assert.equal(quote.data.status, 'ok', JSON.stringify(quote.json));
          const committed = await b.client.request(
            `/api/reservations/${b.reference}/change-dates`,
            { quoteId: quote.data.quoteId, idempotencyKey: randomUUID() },
          );
          assert.equal(committed.status, 200, JSON.stringify(committed.json));
          assert.equal(committed.data.status, 'payment_required');
          const held = await store.loadStoredReservation(b.reference);
          assert.ok(held?.pendingChange);
          assert.equal(held.stay.checkIn, original.stay.checkIn);
          assert.equal(
            (await new Guest().request('/api/quote', stay(102))).data.status,
            'unavailable',
          );
          const ref = await payment(
            b.reference,
            held.pendingChange.amountDueMinor,
          );
          await pool.query('UPDATE payments SET note=$1 WHERE reference=$2', [
            held.pendingChange.changeId,
            ref,
          ]);
          assert.ok((await settle(ref, held.pendingChange.amountDueMinor)).ok);
          const after = await store.loadStoredReservation(b.reference);
          assert.equal(after?.roomId, held.pendingChange.roomId);
          assert.equal(after?.stay.checkIn, future(101));
          assert.equal(after?.totals.totalMinor, 300000);
          assert.equal(after?.paidMinor, 300000);
        },
      );
      await t.test(
        'date-change transfer records actual funds and queues only the owed refund',
        async () => {
          const { createAccessToken } = await import('../lib/auth/tokens');
          const { createCsrfToken } = await import('../lib/http/csrf');
          const { COOKIE_NAMES } = await import('../lib/cookies/constants');
          const { createSession } =
            await import('../lib/db/repositories/staff.repo');
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const session = await createSession({
            staffUserId: owner,
            sessionTokenHash: randomUUID(),
            expiresAt: new Date(Date.now() + 600_000),
            stepUpVerifiedAt: new Date(),
          });
          const staff = new Guest();
          staff.csrf = createCsrfToken();
          staff.cookies.set(COOKIE_NAMES.ADMIN_CSRF, staff.csrf);
          staff.cookies.set(
            COOKIE_NAMES.ADMIN_ACCESS,
            createAccessToken(
              { sub: owner, sid: session.id, role: 'owner' },
              600,
            ),
          );
          for (const [offset, edge] of [
            [190, 'short'],
            [200, 'excess'],
            [210, 'expired'],
            [220, 'unavailable'],
          ] as const) {
            const bookingUnderTest = await booking(offset);
            await settle(await payment(bookingUnderTest.reference));
            await manage(bookingUnderTest);
            const ref = bookingUnderTest.reference;
            const q = await bookingUnderTest.client.request(
              `/api/reservations/${ref}/change-quote`,
              {
                checkIn: future(offset + 1),
                checkOut: future(offset + 4),
              },
            );
            assert.equal(q.data.status, 'ok', JSON.stringify(q.json));
            const commit = await bookingUnderTest.client.request(
              `/api/reservations/${ref}/change-dates`,
              {
                quoteId: q.data.quoteId,
                idempotencyKey: randomUUID(),
              },
            );
            assert.equal(
              commit.data.status,
              'payment_required',
              JSON.stringify(commit.json),
            );
            const r = await store.loadStoredReservation(ref);
            assert.ok(r?.version && r.pendingChange);
            const change = r.pendingChange;
            const [received] = await db
              .insert(payments)
              .values({
                reservationId: r.id,
                reference: randomUUID().slice(0, 20),
                provider: 'bank_transfer',
                type: 'full',
                status: 'pending',
                amountMinor: change.amountDueMinor,
                currency: 'NGN',
              })
              .returning();
            await pool.query(
              "UPDATE reservation_changes SET payment_id=$2, status='awaiting_verification' WHERE id=$1",
              [change.changeId, received.id],
            );
            if (edge === 'expired')
              await pool.query(
                "UPDATE reservation_changes SET hold_expires_at=now()-interval '1 minute' WHERE id=$1",
                [change.changeId],
              );
            if (edge === 'unavailable')
              await pool.query('UPDATE rooms SET is_active=false WHERE id=$1', [
                change.roomId,
              ]);
            const actual =
              change.amountDueMinor +
              (edge === 'short' ? -1000 : edge === 'excess' ? 1000 : 0);
            try {
              const verify = await staff.request(
                `/api/admin/reservations/${r.id}/payments/${received.id}/verify`,
                {
                  action: 'verify',
                  version: r.version,
                  amountMinor: actual,
                  idempotencyKey: randomUUID(),
                },
              );
              assert.equal(verify.status, 200, JSON.stringify(verify.json));
              const after = await store.loadStoredReservation(ref);
              assert.equal(
                after?.stay.checkIn,
                edge === 'excess' ? change.checkIn : r.stay.checkIn,
              );
              assert.equal(after?.paidMinor, r.paidMinor + actual);
              assert.equal(after?.pendingChange, null);
              const due = await pool.query(
                'SELECT amount_minor, status, provider FROM payments WHERE refund_of_payment_id=$1',
                [received.id],
              );
              assert.deepEqual(due.rows, [
                {
                  amount_minor: edge === 'excess' ? 1000 : actual,
                  status: 'pending',
                  provider: 'bank_transfer',
                },
              ]);
            } finally {
              if (edge === 'unavailable')
                await pool.query(
                  'UPDATE rooms SET is_active=true WHERE id=$1',
                  [change.roomId],
                );
            }
          }
        },
      );
      await t.test(
        'admin financial commands serialize versions and replay exactly one result',
        async () => {
          const b = await booking(110);
          await settle(await payment(b.reference));
          const r = await store.loadStoredReservation(b.reference);
          assert.ok(r?.version);
          const source = (
            await pool.query(
              "SELECT id FROM payments WHERE reservation_id=$1 AND type!='refund'",
              [r.id],
            )
          ).rows[0].id;
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const { issueRefundAdmin } =
            await import('../lib/reservations/admin-commands');
          const data = {
            paymentId: source,
            amountMinor: 150000,
            method: 'provider' as const,
            version: r.version,
            idempotencyKey: randomUUID(),
            reason: 'Concurrent command regression',
          };
          const keys = [randomUUID(), randomUUID()];
          const command = (key: string) =>
            reservationCommand(key, data, r.id, (tx) =>
              issueRefundAdmin(r.id, r.version!, data, owner, 'owner', tx),
            );
          const results = await Promise.allSettled(keys.map(command));
          assert.equal(
            results.filter((v) => v.status === 'fulfilled').length,
            1,
          );
          const index = results.findIndex((v) => v.status === 'fulfilled');
          assert.ok(await command(keys[index]));
          assert.equal((await refundRows(b.reference)).length, 1);
        },
      );
      await t.test(
        'provider failure preserves refund entitlement for delayed settlement',
        async () => {
          const p = (await refundRows(main.reference)).find(
            (p) => p.status === 'pending',
          );
          assert.ok(p);
          const result = {
            id: `provider-${p.reference}`,
            reference: p.reference,
            amountMinor: p.amount_minor,
            currency: 'NGN',
            status: 'failed' as const,
          };
          await settleProviderRefund('paystack', result);
          assert.equal(
            (await refundRows(main.reference)).find((v) => v.id === p.id)
              ?.status,
            'pending',
          );
          const r = await store.loadStoredReservation(main.reference);
          assert.ok(r);
          await assert.rejects(
            db.transaction((tx) =>
              requestReservationRefund(
                tx,
                r.id,
                1,
                'cannot reuse failed obligation',
              ),
            ),
          );
          await settleProviderRefund('paystack', {
            ...result,
            status: 'processed',
          });
          assert.equal(
            (await store.loadStoredReservation(main.reference))?.refundedMinor,
            200000,
          );
        },
      );
      await t.test(
        'unresponsive provider request is aborted within the ten-second deadline',
        async () => {
          const { createPaystackProvider } =
            await import('../lib/payments/providers/paystack');
          stallInitialize = true;
          const start = Date.now();
          try {
            await assert.rejects(
              createPaystackProvider().initialize({
                reference: 'timeout-test',
                email: guest.email,
                amountMinor: 100,
                currency: 'NGN',
                callbackUrl: base,
              }),
            );
            assert.ok(Date.now() - start < 12000);
          } finally {
            stallInitialize = false;
          }
        },
      );
      await t.test(
        'a delayed failed recheck cannot overwrite a settled charge',
        async () => {
          const p = (
            await pool.query(
              "SELECT p.id FROM payments p JOIN reservations r ON r.id=p.reservation_id WHERE r.reference=$1 AND p.type!='refund'",
              [main.reference],
            )
          ).rows[0];
          const { registerPaymentProvider } =
            await import('../lib/payments/factory');
          const { createPaystackProvider } =
            await import('../lib/payments/providers/paystack');
          const { recheckPayment } =
            await import('../lib/db/repositories/payments.repo');
          registerPaymentProvider('paystack', () => ({
            ...createPaystackProvider(),
            verifyTransaction: async () => ({
              status: 'failed',
              currency: 'NGN',
              amountMinor: 200000,
            }),
          }));
          try {
            const result = await recheckPayment(p.id);
            assert.equal(result.paymentStatus, 'paid');
          } finally {
            registerPaymentProvider('paystack', createPaystackProvider);
          }
        },
      );
      await t.test(
        'shutdown skips remote work after cancellation of the worker signal',
        async () => {
          const stop = new AbortController();
          stop.abort();
          const posts = refundPosts;
          const { runQueueWorkers } = await import('../lib/workers/queue');
          const unexpected = async () => {
            assert.fail('Started queue work after shutdown');
          };
          await runQueueWorkers({
            healthPort: 0,
            signal: stop.signal,
            intervalMs: 60_000,
            handlers: {
              notifications: unexpected,
              refunds: unexpected,
              payments: unexpected,
              lifecycle: unexpected,
            },
            relay: unexpected,
            checkDatabase: unexpected,
            url: 'redis://127.0.0.1:1',
          });
          assert.equal(refundPosts, posts);
        },
      );
      await t.test(
        'authentication throttling enforces the IP budget before another password check',
        async () => {
          const { createCsrfToken } = await import('../lib/http/csrf');
          const { ADMIN_CSRF_COOKIE_NAME } =
            await import('../lib/cookies/constants');
          const client = new Guest();
          client.csrf = createCsrfToken();
          client.cookies.set(ADMIN_CSRF_COOKIE_NAME, client.csrf);
          for (let i = 0; i < 11; i++) {
            const result = await client.request(
              '/api/admin/auth/login',
              {
                email: `missing${i}@example.test`,
                password: 'Synthetic-Wrong-Password!42',
              },
              { 'x-forwarded-for': '127.9.9.9' },
            );
            assert.equal(result.status, i < 10 ? 401 : 429);
          }
        },
      );
      await t.test(
        'availability rejects impossible and excessive ranges',
        async () => {
          const client = new Guest();
          assert.equal(
            (
              await client.request(
                '/api/rooms/availability?checkIn=2027-02-31&checkOut=2027-03-03',
              )
            ).status,
            422,
          );
          assert.equal(
            (
              await client.request(
                `/api/rooms/availability?checkIn=${future(120)}&checkOut=${future(200)}`,
              )
            ).status,
            422,
          );
        },
      );
      await t.test(
        'admin date changes retain extras and agree with guest snapshot itemization',
        async () => {
          const extra = randomUUID();
          await pool.query(
            "INSERT INTO extras(id,name,slug,price_minor,pricing_unit) VALUES($1,'Workflow Breakfast','workflow-breakfast',15000,'per_night')",
            [extra],
          );
          const input = await payload(130);
          input.extras = [{ id: 'workflow-breakfast', quantity: 2 }];
          const client = new Guest();
          const quote = await client.request('/api/quote', input);
          assert.equal(quote.data.status, 'ok');
          input.expectedTotalMinor = quote.data.breakdown.totalMinor;
          const created = await client.request('/api/reservations', input);
          assert.equal(created.status, 201);
          const r = await store.loadStoredReservation(created.data.reference);
          assert.ok(r?.version);
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const { changeReservationDates, quoteStaffDateChange } =
            await import('../lib/reservations/admin-commands');
          const dates = { checkIn: future(131), checkOut: future(134) };
          await pool.query(
            'UPDATE room_types SET show_price=false WHERE id=$1',
            [r.roomTypeId],
          );
          await pool.query(
            "UPDATE hotel_settings SET cancellation_policy_type='non_refundable'",
          );
          const { fingerprint } = await quoteStaffDateChange(r, dates);
          await assert.rejects(
            changeReservationDates(
              r.id,
              r.version,
              {
                ...dates,
                version: r.version,
                idempotencyKey: randomUUID(),
                quoteFingerprint: '0'.repeat(64),
              },
              owner,
              'owner',
            ),
          );
          try {
            await changeReservationDates(
              r.id,
              r.version,
              {
                checkIn: future(131),
                checkOut: future(134),
                version: r.version,
                idempotencyKey: randomUUID(),
                quoteFingerprint: fingerprint,
              },
              owner,
              'owner',
            );
          } finally {
            await pool.query(
              'UPDATE room_types SET show_price=true WHERE id=$1',
              [r.roomTypeId],
            );
            await pool.query(
              "UPDATE hotel_settings SET cancellation_policy_type='moderate'",
            );
          }
          const after = await store.loadStoredReservation(r.reference);
          assert.ok(after);
          assert.equal(after.snapshot.breakdown.extras[0].totalMinor, 90000);
          assert.equal(after.totals.totalMinor, 390000);
          assert.equal(after.snapshot.breakdown.totalMinor, 390000);
          assert.equal(after.snapshot.policy.cancellation.nonRefundable, false);
          assert.deepEqual(after.extras, [
            { id: 'workflow-breakfast', quantity: 2 },
          ]);
        },
      );
      await t.test(
        'cash and POS require a second reviewer and audit once under retries',
        async () => {
          const {
            reconcilePaymentsBulk,
            unreconcilePayment,
            getPaymentDetail,
          } = await import('../lib/db/repositories/payments.repo');
          const owner = (
            await pool.query("SELECT id FROM staff_users WHERE role='owner'")
          ).rows[0].id;
          const manager = randomUUID();
          await pool.query(
            "INSERT INTO staff_users(id,email,password_hash,first_name,last_name,role) VALUES($1,'reviewer@example.test','synthetic-hash','Test','Reviewer','manager')",
            [manager],
          );
          const { rows: transactions } = await pool.query(
            `INSERT INTO payments(reservation_id,reference,provider,type,status,amount_minor,currency,paid_at,recorded_by,note)
        SELECT r.id,gen_random_uuid()::text,method::payment_provider,'full','paid',12345,'NGN',now(),$1,'original receipt'
        FROM (SELECT id FROM reservations LIMIT 1) r CROSS JOIN unnest(array['cash','pos']) method RETURNING id`,
            [owner],
          );
          const ids = transactions.map((t) => t.id);
          assert.equal(ids.length, 2);
          const input = {
            actorId: manager,
            actorRole: 'manager' as const,
            paymentIds: [...ids, ids[0], randomUUID()],
            note: 'Till and terminal matched',
          };
          assert.equal(
            (
              await reconcilePaymentsBulk({
                ...input,
                actorId: owner,
                actorRole: 'owner',
              })
            ).reconciledCount,
            0,
          );
          const results = await Promise.all([
            reconcilePaymentsBulk(input),
            reconcilePaymentsBulk(input),
          ]);
          assert.equal(
            results[0].reconciledCount + results[1].reconciledCount,
            2,
          );
          assert.equal(results[0].skippedCount + results[1].skippedCount, 2);
          assert.equal(results[0].missingCount, 1);
          assert.equal(
            (
              await pool.query(
                "SELECT id FROM audit_logs WHERE action='reconcile' AND entity_id=ANY($1::text[])",
                [ids],
              )
            ).rowCount,
            2,
          );
          const detail = await getPaymentDetail(ids[0]);
          assert.equal(detail?.recordedBy, owner);
          assert.equal(detail?.reconciledBy, manager);
          assert.equal(detail?.note, 'original receipt');
          assert.equal(detail?.reconciliationNote, input.note);
          const undo = {
            actorId: owner,
            actorRole: 'owner' as const,
            paymentId: ids[0],
            reason: 'Terminal mismatch',
          };
          assert.equal(
            (
              await unreconcilePayment({
                ...undo,
                actorId: manager,
                actorRole: 'manager',
              })
            ).ok,
            false,
          );
          assert.equal((await unreconcilePayment(undo)).ok, true);
          assert.equal((await unreconcilePayment(undo)).ok, false);
          assert.equal((await getPaymentDetail(ids[0]))?.recordedBy, owner);
          assert.equal(
            (
              await pool.query(
                "SELECT id FROM audit_logs WHERE action='unreconcile' AND entity_id=$1",
                [ids[0]],
              )
            ).rowCount,
            1,
          );
        },
      );
      await t.test(
        'payment report SQL aggregation equals the raw ledger calculation',
        async () => {
          const { getPaymentsSummary } =
            await import('../lib/db/repositories/payments.repo');
          const { computePaymentSummary } =
            await import('../lib/payments/reconciliation');
          const from = new Date(Date.now() - 86400000).toISOString(),
            to = new Date(Date.now() + 86400000).toISOString();
          const rows = (await pool.query('SELECT * FROM payments')).rows;
          const raw = rows
            .filter((p) => {
              const date = p.status === 'paid' ? p.paid_at : p.created_at;
              return date && new Date(from) <= date && date <= new Date(to);
            })
            .map((p) => ({
              id: p.id,
              type: p.type,
              status: p.status,
              amountMinor: p.amount_minor,
              reconciled: p.reconciled,
              provider: p.provider,
              method:
                p.channel === 'manual_bank'
                  ? 'card'
                  : (p.channel ??
                    (p.provider === 'bank_transfer'
                      ? 'bank_transfer'
                      : 'card')),
              createdAt: p.created_at,
            }));
          assert.deepEqual(
            await getPaymentsSummary(from, to),
            computePaymentSummary({
              currentPayments: raw,
              range: { from, to, label: 'Selected Range' },
            }),
          );
        },
      );
      await t.test(
        'dashboard preserves large receipts and signed refund comparisons',
        async () => {
          const { getDashboardRevenue } =
            await import('../lib/db/repositories/dashboard.repo');
          const { rows } = await pool.query(
            'SELECT id FROM reservations LIMIT 1',
          );
          await pool.query(
            `INSERT INTO payments(reservation_id,reference,provider,type,status,amount_minor,currency,paid_at)
           VALUES ($1,$2,'cash','full','paid',1500000000,'NGN','2020-01-01T12:00:00Z'),
                  ($1,$3,'cash','full','paid',1000000000,'NGN','2020-01-01T12:00:00Z'),
                  ($1,$4,'cash','refund','paid',20000,'NGN','2020-01-02T12:00:00Z'),
                  ($1,$5,'cash','refund','paid',10000,'NGN','2020-01-03T12:00:00Z')`,
            [
              rows[0].id,
              ...Array.from({ length: 4 }, () => randomUUID().slice(0, 20)),
            ],
          );
          const large = await getDashboardRevenue('today', '2020-01-01');
          assert.equal(large.current.paymentsReceivedMinor, 2_500_000_000);
          const refunds = await getDashboardRevenue('today', '2020-01-03');
          assert.equal(refunds.current.paymentsReceivedMinor, -10_000);
          assert.equal(refunds.changePercent.payments, 50);
        },
      );
      await t.test(
        'backup restores data and allocation constraints into a fresh database',
        async () => {
          const { verifyRecovery } =
            await import('../scripts/lib/verify-recovery');
          const container = testConfig.RECOVERY_TEST_CONTAINER;
          assert.ok(
            container,
            'RECOVERY_TEST_CONTAINER is required for the integration recovery gate',
          );
          const result = await verifyRecovery(databaseUrl, container);
          assert.ok(result.rowsVerified > 0);
          t.diagnostic(JSON.stringify(result));
        },
      );
      await t.test(
        'browser verifies ownership and renders confirmed paid booking',
        async () => {
          const b = await booking(95);
          const ref = await payment(b.reference);
          await settle(ref);
          const { chromium, expect } = await import('@playwright/test');
          const browser = await chromium.launch({ headless: true });
          try {
            const page = await browser.newPage();
            const response = await page.goto(
              `${base}/booking/confirmation?ref=${b.reference}`,
              {
                waitUntil: 'domcontentloaded',
                timeout: 120_000,
              },
            );
            assert.ok(response && response.status() < 500);
            assert.ok(!(await page.textContent('body'))?.includes(guest.email));
            await page
              .getByLabel('Email used for the booking')
              .fill(guest.email);
            await page
              .getByRole('button', { name: 'Verify and view booking' })
              .click();
            await expect(page.locator('#status-title')).toContainText(
              /confirmed/i,
              {
                timeout: 15_000,
              },
            );
            await expect(
              page.getByText(b.reference, { exact: true }).first(),
            ).toBeVisible();
            const body = await page.textContent('body');
            assert.ok(body?.includes('Paid'));
            assert.ok(!body?.includes('Application error'));
          } finally {
            await browser.close();
          }
        },
      );
    } finally {
      if (app) {
        const { readFile } = await import('node:fs/promises');
        const log = await readFile(`${app.dir}/server.log`, 'utf8');
        if (testConfig.REMEDIATION_VERBOSE) t.diagnostic(log);
      }
      await app?.stop();
      await closeDb();
      await pool.end();
      provider.closeAllConnections();
      await new Promise<void>((resolve) => provider.close(() => resolve()));
      try {
        // Let PostgreSQL finish closing the pools without terminating idle clients.
        await admin.query(`DROP DATABASE "${name}"`);
      } finally {
        await admin.end();
      }
    }
  },
);
