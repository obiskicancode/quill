import assert from 'node:assert/strict';
import { test } from 'node:test';

import { POST } from '../app/api/telemetry/errors/route';
import { config } from '../config';
import { reportClientError } from '../lib/client-logger';

const origin = new URL(config.SITE.URL).origin;
const report = {
  scope: 'page',
  name: 'Error',
  message: 'Page failed',
  digest: 'digest-1',
};

function request(body: unknown, ip: string, source = origin): Request {
  return new Request(`${origin}/api/telemetry/errors`, {
    method: 'POST',
    headers: {
      Origin: source,
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  });
}

test('browser reports use a bounded payload and tolerate delivery failures', async (t) => {
  const calls: Array<{ url: unknown; init: RequestInit | undefined }> = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (url: unknown, init?: RequestInit) => {
      calls.push({ url, init });
      throw new Error('offline');
    },
  );
  reportClientError(
    Object.assign(new Error('x'.repeat(2000)), { digest: 'digest-1' }),
    'page',
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls[0].url, '/api/telemetry/errors');
  assert.equal(calls[0].init?.keepalive, true);
  const payload = JSON.parse(String(calls[0].init?.body));
  assert.equal(payload.message.length, 1000);
  assert.equal(payload.digest, 'digest-1');
  assert.equal(payload.stack, undefined);
});

test('report endpoint validates origin, payload and size without needing a database', async () => {
  assert.equal((await POST(request(report, '192.0.2.1'))).status, 200);
  assert.equal(
    (await POST(request(report, '192.0.2.2', 'https://foreign.example')))
      .status,
    403,
  );
  assert.equal(
    (
      await POST(
        request({ ...report, scope: 'forged', token: 'secret' }, '192.0.2.3'),
      )
    ).status,
    400,
  );
  assert.equal(
    (await POST(request({ ...report, message: 'x'.repeat(5000) }, '192.0.2.4')))
      .status,
    413,
  );
});

test('report endpoint rate limits repeated browser reports', async () => {
  for (let index = 0; index < 10; index++)
    assert.equal((await POST(request(report, '192.0.2.5'))).status, 200);
  const response = await POST(request(report, '192.0.2.5'));
  assert.equal(response.status, 429);
  assert.ok(response.headers.get('Retry-After'));
});
