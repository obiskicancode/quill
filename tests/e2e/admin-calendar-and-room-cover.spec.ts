import { randomUUID } from 'node:crypto';

import { hmacSign } from '@/lib/auth/crypto';
import { createSignedToken } from '@/lib/auth/tokens';
import {
  ADMIN_CSRF_COOKIE_NAME,
  COOKIE_NAMES,
  CSRF_HEADER_NAME,
} from '@/lib/cookies/constants';
import { addDays, todayISO } from '@/lib/dates';

import {
  E2E_ADMIN_CSRF_SECRET,
  E2E_AUTH_SECRET,
  expect,
  test,
} from './fixtures';

test('calendar block mutations replay once, roll audits back, and reject a stale concurrent edit', async ({
  db,
  request,
}) => {
  const {
    rows: [owner],
  } = await db.query("SELECT id FROM staff_users WHERE role = 'owner'");
  const {
    rows: [room],
  } = await db.query("SELECT id FROM rooms WHERE room_number = 'E2E-1'");
  const {
    rows: [session],
  } = await db.query(
    "INSERT INTO staff_sessions (staff_user_id, session_token_hash, expires_at, step_up_verified_at) VALUES ($1,$2,now()+interval '10 min',now()) RETURNING id",
    [owner.id, randomUUID()],
  );
  const csrfBody = `${randomUUID()}.${Math.floor(Date.now() / 1000) + 600}`;
  const csrf = `${csrfBody}.${hmacSign('admin.csrf.' + csrfBody, E2E_ADMIN_CSRF_SECRET).slice(0, 32)}`;
  const access = createSignedToken(
    { sub: owner.id, sid: session.id, role: 'owner' },
    E2E_AUTH_SECRET,
    600,
  );
  const headers = {
    cookie: `${COOKIE_NAMES.ADMIN_ACCESS}=${access}; ${ADMIN_CSRF_COOKIE_NAME}=${csrf}`,
    [CSRF_HEADER_NAME]: csrf,
  };
  const startDate = addDays(todayISO(), 80);
  const endDate = addDays(startDate, 2);
  const data = {
    roomIds: [room.id],
    startDate,
    endDate,
    reason: 'maintenance',
    idempotencyKey: randomUUID(),
  };

  // A later insert fails after the earlier valid room; its audit must roll back too.
  const broken = await request.post('/api/admin/blocks', {
    headers,
    data: {
      ...data,
      idempotencyKey: randomUUID(),
      roomIds: [room.id, 'ffffffff-ffff-4fff-bfff-ffffffffffff'],
    },
  });
  expect(broken.status(), await broken.text()).toBe(500);
  const {
    rows: [nothing],
  } = await db.query(
    `
    SELECT (SELECT count(*)::int FROM room_blocks WHERE start_date=$1) AS blocks,
           (SELECT count(*)::int FROM audit_logs WHERE action='block.create' AND changes->'after'->>'startDate'=$1::text) AS audits
  `,
    [startDate],
  );
  expect(nothing).toEqual({ blocks: 0, audits: 0 });

  const posts = await Promise.all(
    Array.from({ length: 2 }, () =>
      request.post('/api/admin/blocks', { headers, data }),
    ),
  );
  for (const post of posts) expect(post.status(), await post.text()).toBe(201);
  expect(await posts[0].json()).toEqual(await posts[1].json());
  const changed = await request.post('/api/admin/blocks', {
    headers,
    data: { ...data, notes: 'Different payload' },
  });
  expect(changed.status()).toBe(409);
  expect(await changed.text()).toContain('Idempotency key');

  const {
    rows: [block],
  } = await db.query(
    'SELECT id, updated_at FROM room_blocks WHERE start_date=$1 AND room_id=$2',
    [startDate, room.id],
  );
  const {
    rows: [created],
  } = await db.query(
    "SELECT count(*)::int AS count FROM audit_logs WHERE action='block.create' AND entity_id=$1",
    [block.id],
  );
  expect(created.count).toBe(1);
  const edits = await Promise.all(
    ['First edit', 'Second edit'].map((notes) =>
      request.patch('/api/admin/blocks/' + block.id, {
        headers,
        data: {
          roomId: room.id,
          startDate,
          endDate,
          reason: data.reason,
          version: block.updated_at.toISOString(),
          notes,
        },
      }),
    ),
  );
  expect(
    edits.map((edit) => edit.status()).sort(),
    await Promise.all(edits.map((edit) => edit.text())).then(JSON.stringify),
  ).toEqual([200, 409]);
  const {
    rows: [updated],
  } = await db.query(
    "SELECT count(*)::int AS count FROM audit_logs WHERE action='block.update' AND entity_id=$1",
    [block.id],
  );
  expect(updated.count).toBe(1);
});

test('public room cover follows the active pin and excludes unpublished photos', async ({
  db,
  page,
}) => {
  const {
    rows: [room],
  } = await db.query("SELECT id FROM room_types WHERE slug='e2e-room'");
  const first = '/quill-e2e-first.webp';
  const pinned = '/quill-e2e-pin.webp';
  await db.query(
    "INSERT INTO gallery_images (room_type_id,category,image_url,alt_text,sort_order,is_active) VALUES ($1,'rooms',$2,'First room photo',0,true),($1,'rooms',$3,'Pinned room photo',10,true)",
    [room.id, first, pinned],
  );
  await db.query('UPDATE room_types SET cover_image_url=$2 WHERE id=$1', [
    room.id,
    pinned,
  ]);

  const cover = page.locator('meta[property="og:image"]').first();
  await page.goto('/rooms/e2e-room');
  await expect(cover).toHaveAttribute('content', new RegExp(pinned + '$'));

  await db.query(
    'UPDATE gallery_images SET is_active=false WHERE room_type_id=$1 AND image_url=$2',
    [room.id, pinned],
  );
  await page.reload();
  await expect(cover).toHaveAttribute('content', new RegExp(first + '$'));

  await db.query(
    'UPDATE gallery_images SET is_active=false WHERE room_type_id=$1',
    [room.id],
  );
  await page.reload();
  await expect(
    page.locator('meta[property="og:image"][content$="' + pinned + '"]'),
  ).toHaveCount(0);
  await expect(page.locator('img[alt="Pinned room photo"]')).toHaveCount(0);
});
