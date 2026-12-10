import { seedConfig } from '@/config/seed';
import { ERROR_MESSAGES } from '@/constants/error-messages';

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
      throw new Error(ERROR_MESSAGES.INVALID_DATABASE_PROTOCOL);
    return parsed.hostname.toLowerCase();
  } catch {
    throw new Error(
      ERROR_MESSAGES.DATABASE_URL_IS_NOT_A_VALID_POSTGRESQL_CONNECTION_URL,
    );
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
  nodeEnv: string | undefined = seedConfig.NODE_ENV,
): void {
  if (nodeEnv === 'production') {
    throw new Error(
      ERROR_MESSAGES.REFUSING_TO_RUN_DEMO_AND_E2E_SEED_DATA_ARE_NEVER_ALLOWED_WHEN_NODE_ENV_PRODUCTION,
    );
  }
}

export function assertDemoAllowed(input: DemoGuardInput): DemoGuardResult {
  const host = databaseHost(input.databaseUrl);
  assertNotProduction(input.nodeEnv ?? seedConfig.NODE_ENV);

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
    ERROR_MESSAGES.DEMO_DATABASE_HOST_REFUSED(host) +
      ERROR_MESSAGES.DEMO_DATABASE_HOST_ALLOWLIST_HINT(DEMO_OVERRIDE_FLAG),
  );
}

export function assertE2ETarget(
  baseUrl: string,
  templateUrl: string,
  nodeEnv = seedConfig.NODE_ENV,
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
      ERROR_MESSAGES.E2E_TEMPLATE_MUST_BE_ON_THE_SAME_LOCAL_POSTGRESQL_SERVER_AS_DATABASE_URL,
    );
  if (
    source.pathname === target.pathname ||
    !/(?:^|_)e2e(?:_|$)/i.test(decodeURIComponent(target.pathname.slice(1)))
  )
    throw new Error(
      ERROR_MESSAGES.E2E_TEMPLATE_MUST_BE_A_SEPARATE_DATABASE_WITH_E2E_IN_ITS_NAME,
    );
}
