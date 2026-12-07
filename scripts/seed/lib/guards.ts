import { logger } from '../../../lib/logger';
import { DEMO_OVERRIDE_FLAG, hasFlag } from './args';

export interface DemoGuardInput {
  nodeEnv?: string;
  databaseUrl: string;
  allowlist?: string;
  argv?: string[];
}

export interface DemoGuardResult {
  host: string;
  viaOverrideFlag: boolean;
}

export function databaseHost(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol))
      throw new Error('Invalid database protocol');
    return parsed.hostname.toLowerCase();
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL connection URL');
  }
}

export function parseHostAllowlist(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function matchesAllowlist(host: string, allowlist: string[]): boolean {
  return allowlist.some((entry) => {
    if (entry === host) return true;
    if (entry.startsWith('[') && entry.endsWith(']')) return entry === host;
    if (entry === '::1') return host === '[::1]';
    const ipv6 = entry.match(/^(\[[^\]]+\])(?::\d+)?$/);
    return (ipv6?.[1] ?? entry.split(':')[0]) === host;
  });
}

export function assertNotProduction(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): void {
  if (nodeEnv === 'production') {
    throw new Error(
      'Refusing to run: demo and E2E seed data are never allowed when NODE_ENV=production.',
    );
  }
}

export function assertDemoAllowed(input: DemoGuardInput): DemoGuardResult {
  const host = databaseHost(input.databaseUrl);
  assertNotProduction(input.nodeEnv ?? process.env.NODE_ENV);

  const allowlist = parseHostAllowlist(input.allowlist);
  if (matchesAllowlist(host, allowlist)) {
    return { host, viaOverrideFlag: false };
  }

  if (hasFlag(input.argv ?? [], DEMO_OVERRIDE_FLAG)) {
    logger.warn(
      `\n*** WARNING: ${DEMO_OVERRIDE_FLAG} bypassed DEMO_DB_HOST_ALLOWLIST for ${host}. ***\n` +
        '*** This will write fake demo data to that database. ***\n',
    );
    return { host, viaOverrideFlag: true };
  }

  throw new Error(
    `Refusing to seed demo data on database host "${host}". ` +
      `Add it to DEMO_DB_HOST_ALLOWLIST or pass ${DEMO_OVERRIDE_FLAG} on a non-production host.`,
  );
}

export function assertE2ETarget(
  baseUrl: string,
  templateUrl: string,
  nodeEnv = process.env.NODE_ENV,
): void {
  assertNotProduction(nodeEnv);
  databaseHost(baseUrl);
  databaseHost(templateUrl);
  const source = new URL(baseUrl),
    target = new URL(templateUrl);
  const local = ['localhost', '127.0.0.1', '[::1]'];
  if (
    !local.includes(target.hostname) ||
    source.hostname !== target.hostname ||
    source.port !== target.port
  )
    throw new Error(
      'E2E template must be on the same local PostgreSQL server as DATABASE_URL.',
    );
  if (
    source.pathname === target.pathname ||
    !/(?:^|_)e2e(?:_|$)/i.test(decodeURIComponent(target.pathname.slice(1)))
  )
    throw new Error(
      'E2E template must be a separate database with e2e in its name.',
    );
}
