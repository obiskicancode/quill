import assert from 'node:assert/strict';
import { test } from 'node:test';

import { config } from '@/config';
import {
  getDnsEmailTemplate,
  listDnsEmailTemplates,
  saveDnsEmailTemplate,
  TemplateVariablesChangedError,
} from '@/lib/notifications/templates';

test('Quill can edit DNS template content with the management key while preserving variables', async (t) => {
  const applicationId = '42daff09-52f2-424d-a306-eabfa5718287';
  const original = { ...config.NOTIFICATIONS };
  t.after(() => Object.assign(config.NOTIFICATIONS, original));
  Object.assign(config.NOTIFICATIONS, {
    API_URL: 'https://notifications.example.test/api/v1',
    APPLICATION_ID: applicationId,
    API_KEY: 'test-delivery',
    MANAGEMENT_API_KEY: 'test-management',
  });

  const code = 'recipient_test_alert';
  const id = '8b258a21-2d87-4ca0-ac63-8aba9e752923';
  const updatedId = '11111111-1111-4111-8111-111111111111';
  const template = {
    id,
    application_id: applicationId,
    name: code,
    type: 'EMAIL',
    subject: 'Hello {{recipient}}',
    body: '<p>{{staff_name}} at {{timestamp}}</p>',
    version: 1,
  };
  let writes = 0;
  let current = template;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const key = new Headers(init.headers).get('x-api-key');
    if (path.endsWith('/applications/me')) {
      assert.equal(key, 'test-management');
      return Response.json({ data: { id: applicationId } });
    }
    if (init.method === 'GET') {
      assert.equal(key, 'test-delivery');
      if (path === '/api/v1/templates') {
        return Response.json({
          data: {
            templates: [
              current,
              template,
              { ...template, type: 'PUSH', version: 10 },
              { ...template, application_id: updatedId, version: 20 },
            ],
          },
        });
      }
      assert.ok(path.endsWith('/templates/' + code));
    } else {
      assert.equal(key, 'test-management');
      assert.equal(init.method, 'PATCH');
      assert.equal(path, '/api/v1/templates/' + id);
      const { subject, body } = JSON.parse(String(init.body));
      current = { ...current, id: updatedId, subject, body, version: 2 };
      writes++;
    }
    return Response.json({ data: current });
  });

  assert.deepEqual(await getDnsEmailTemplate(code), template);
  const draft = {
    expectedId: id,
    subject: 'A test for {{recipient}}',
    body: '<div>{{staff_name}} sent this at {{timestamp}}</div>',
  };
  for (const changes of [
    { subject: 'No variable' },
    { subject: 'A test for {{other_recipient}}' },
    { subject: 'A test for {{{recipient}}}' },
    { body: draft.body + '{{recipient}}' },
    { body: draft.body + '{{' },
    { body: draft.body + '{{=<% %>=}}' },
  ]) {
    await assert.rejects(
      saveDnsEmailTemplate(code, { ...draft, ...changes }),
      TemplateVariablesChangedError,
    );
  }
  assert.equal(writes, 0);
  assert.equal((await saveDnsEmailTemplate(code, draft)).version, 2);
  assert.deepEqual([...(await listDnsEmailTemplates()).values()], [current]);
  await assert.rejects(saveDnsEmailTemplate(code, draft), { status: 409 });
  await saveDnsEmailTemplate(code, { ...draft, expectedId: updatedId });
  assert.equal(writes, 1);
});
