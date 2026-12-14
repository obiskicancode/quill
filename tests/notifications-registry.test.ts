import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  listTemplateRegistry,
  requireNotificationDefinition,
} from '../lib/notifications/registry';

test('each notification has its own service template code and matching provisioning example', () => {
  const definitions = listTemplateRegistry();
  const templates = JSON.parse(
    readFileSync('tests/fixtures/notification-templates.json', 'utf8'),
  ) as { name: string; subject: string; body: string }[];
  assert.equal(
    new Set(definitions.map((d) => d.templateCode)).size,
    definitions.length,
  );
  for (const definition of definitions) {
    const template = templates.find((t) => t.name === definition.templateCode);
    assert.ok(template, definition.key);
    const placeholders = Array.from(
      (template.subject + template.body).matchAll(/\{\{(\w+)\}\}/g),
      (match) => match[1],
    );
    for (const variable of placeholders)
      assert.ok(
        definition.allowedPlaceholders.includes(variable),
        `${definition.key}.${variable}`,
      );
    for (const variable of definition.allowedPlaceholders)
      assert.equal(
        typeof definition.sampleVariables[variable],
        'string',
        `${definition.key}.${variable}`,
      );
    assert.equal('defaultBody' in definition, false);
  }
  assert.throws(
    () => requireNotificationDefinition('unknown'),
    /not registered/,
  );
});
