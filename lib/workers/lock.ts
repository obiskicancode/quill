import type { Client } from 'pg';

// Stable, application-specific advisory lock key shared by all worker replicas.
const LOCK_KEY = [1364543820, 1];

/** Session locks must be acquired and released using the same connection. */
export async function withLifecycleLock(
  client: Pick<Client, 'query'>,
  run: () => Promise<unknown>,
): Promise<boolean> {
  const result = await client.query<{ acquired: boolean }>(
    'SELECT pg_try_advisory_lock($1, $2) AS acquired',
    LOCK_KEY,
  );
  if (!result.rows[0]?.acquired) return false;
  try {
    await run();
  } finally {
    await client.query('SELECT pg_advisory_unlock($1, $2)', LOCK_KEY);
  }
  return true;
}
