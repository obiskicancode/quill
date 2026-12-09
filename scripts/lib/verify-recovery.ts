import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

import { subprocessEnvironment } from '@/config/testing';
import { ERROR_MESSAGES } from '@/constants/error-messages';

/** Destructive work is limited to a newly generated test database on loopback. */
export async function verifyRecovery(databaseUrl: string, container: string) {
  const url = new URL(databaseUrl);
  if (
    !['127.0.0.1', 'localhost'].includes(url.hostname) ||
    !/^\/quill_test(?:_[a-f0-9]+)?$/.test(url.pathname)
  )
    throw new Error(
      ERROR_MESSAGES.RECOVERY_VERIFICATION_REQUIRES_AN_EXPLICITLY_NAMED_LOCAL_QUILL_TEST_DATABASE,
    );
  if (!/^[a-zA-Z0-9_-]+$/.test(container))
    throw new Error(ERROR_MESSAGES.INVALID_TEST_CONTAINER_NAME);
  const source = url.pathname.slice(1);
  const restored = `quill_test_${randomUUID().replaceAll('-', '')}`;
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const started = Date.now();
  const run = (binary: string, args: string[], input?: Buffer) =>
    new Promise<Buffer>((resolve, reject) => {
      // Credentials are only passed through environment; never printed or included in argv.
      const child = spawn(
        'docker',
        [
          'exec',
          '-i',
          '-e',
          'PGUSER',
          '-e',
          'PGPASSWORD',
          container,
          binary,
          '-h',
          '127.0.0.1',
          ...args,
        ],
        {
          env: {
            ...subprocessEnvironment(),
            PGUSER: decodeURIComponent(url.username),
            PGPASSWORD: decodeURIComponent(url.password),
          },
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      const chunks: Buffer[] = [],
        errors: Buffer[] = [];
      child.stdout.on('data', (c) => chunks.push(c));
      child.stderr.on('data', (c) => errors.push(c));
      child.on('error', reject);
      child.on('exit', (code) =>
        code === 0
          ? resolve(Buffer.concat(chunks))
          : reject(
              new Error(
                ERROR_MESSAGES.COMMAND_FAILED(binary, Buffer.concat(errors)),
              ),
            ),
      );
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    });
  let target: Client | undefined;
  let created = false;
  try {
    const tables = (
      await client.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
      )
    ).rows.map((r) => r.tablename);
    const counts = async (c: Client) =>
      Object.fromEntries(
        await Promise.all(
          tables.map(async (table) => [
            table,
            (
              await c.query(
                `SELECT count(*)::int n FROM "${table.replaceAll('"', '""')}"`,
              )
            ).rows[0].n,
          ]),
        ),
      );
    const before = await counts(client);
    const archive = await run('pg_dump', [
      '--format=custom',
      '--no-owner',
      '--no-acl',
      '--dbname',
      source,
    ]);
    await client.query(`CREATE DATABASE "${restored}"`);
    created = true;
    await run(
      'pg_restore',
      ['--exit-on-error', '--no-owner', '--no-acl', '--dbname', restored],
      archive,
    );
    const targetUrl = new URL(databaseUrl);
    targetUrl.pathname = `/${restored}`;
    target = new Client({ connectionString: targetUrl.toString() });
    await target.connect();
    const after = await counts(target);
    if (JSON.stringify(before) !== JSON.stringify(after))
      throw new Error(ERROR_MESSAGES.RESTORED_TABLE_COUNTS_DIFFER);
    const invariants = await target.query(
      'SELECT count(*)::int n FROM room_allocations a LEFT JOIN rooms r ON r.id=a.room_id WHERE r.id IS NULL',
    );
    if (invariants.rows[0].n !== 0)
      throw new Error(ERROR_MESSAGES.RESTORED_ALLOCATION_HAS_ORPHANED_ROOMS);
    // Validate actual exclusion presence without depending on a constraint naming convention.
    const exclusions = await target.query(
      "SELECT count(*)::int n FROM pg_constraint WHERE contype='x' AND conrelid='room_allocations'::regclass",
    );
    if (exclusions.rows[0].n !== 1)
      throw new Error(ERROR_MESSAGES.RESTORED_ALLOCATION_EXCLUSION_IS_MISSING);
    return {
      tablesVerified: tables.length,
      rowsVerified: Object.values(before).reduce<number>(
        (n, v) => n + Number(v),
        0,
      ),
      archiveBytes: archive.length,
      elapsedMs: Date.now() - started,
    };
  } finally {
    await target?.end();
    if (created) await client.query(`DROP DATABASE "${restored}" WITH (FORCE)`);
    await client.end();
  }
}
