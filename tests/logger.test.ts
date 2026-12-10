import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { transports } from 'winston';

import { flushLogger, logger, redactLogValue } from '../lib/logger';

test('logger preserves context and nested errors while redacting credentials and SQL parameters', () => {
  const error = new Error(
    'Failed query: INSERT INTO staff VALUES ($1)\nparams: private-value',
    {
      cause: new Error('database unavailable'),
    },
  );
  const value = {
    reservationId: 'reservation-1',
    nested: {
      accessToken: 'secret-token',
      passwordHash: 'secret-hash',
      headers: { authorization: 'Bearer secret' },
    },
    error,
    url: 'postgresql://user:password@localhost/db?token=secret-token',
    link: 'https://example.test/admin/reset-password/reset-token?invite=1',
    amount: 100n,
  };
  Object.assign(error, { digest: 'digest-1' });
  const result = redactLogValue(value) as Record<string, unknown>;
  const output = JSON.stringify(result);
  assert.equal(result.reservationId, 'reservation-1');
  assert.equal(result.amount, '100');
  assert.match(output, /database unavailable/);
  assert.match(output, /digest-1/);
  assert.match(output, /Error/);
  for (const secret of [
    'secret-token',
    'secret-hash',
    'user:password',
    'reset-token',
    'private-value',
  ])
    assert.ok(!output.includes(secret), secret);
});

test('redaction supports circular metadata and AggregateError causes', () => {
  const value: Record<string, unknown> = {};
  value.self = value;
  value.error = new AggregateError(
    [new Error('first'), new Error('second')],
    'batch failed',
  );
  const output = JSON.stringify(redactLogValue(value));
  assert.match(output, /Circular/);
  assert.match(output, /first/);
  assert.match(output, /second/);
});

test('Winston emits timestamped JSON, filters levels and drains its output', async () => {
  const stream = new PassThrough();
  let output = '';
  stream.on('data', (chunk) => {
    output += String(chunk);
  });
  logger.clear();
  logger.add(new transports.Stream({ stream }));
  logger.level = 'info';
  logger.debug('hidden');
  logger.info('booking.created', {
    reservationId: 'reservation-1',
    token: 'private-token',
  });
  logger.error('booking.failed', { error: new Error('database unavailable') });
  await flushLogger();
  const entries = output
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].message, 'booking.created');
  assert.equal(entries[0].level, 'info');
  assert.equal(entries[0].service, 'quill');
  assert.ok(Number.isFinite(Date.parse(entries[0].timestamp)));
  assert.equal(entries[0].token, '[REDACTED]');
  assert.equal(entries[1].error.message, 'database unavailable');
  assert.match(entries[1].error.stack, /Error: database unavailable/);
});
