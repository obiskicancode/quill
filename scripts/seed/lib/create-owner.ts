import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';

import { seedConfig } from '@/config/seed';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { staffUsers } from '@/db/schema';
import { hashPassword, validatePassword } from '@/lib/auth/password';

import { flushLogger, logger } from '../../../lib/logger';

type OwnerExecutor = Pick<typeof db, 'select' | 'insert'>;

function required(name: string): string {
  const value = seedConfig[name as keyof typeof seedConfig]?.trim();
  if (!value)
    throw new Error(ERROR_MESSAGES.ENVIRONMENT_VARIABLE_REQUIRED(name));
  return value;
}

export interface OwnerSeedResult {
  created: boolean;
  email: string;
}

/**
 * Creates the first owner account. It refuses when any owner already exists so
 * bootstrap can be re-run safely without changing production credentials.
 */
export async function runOwnerSeed(
  executor: OwnerExecutor = db,
): Promise<OwnerSeedResult> {
  const [existing] = await executor
    .select({ id: staffUsers.id, email: staffUsers.email })
    .from(staffUsers)
    .where(eq(staffUsers.role, 'owner'))
    .limit(1);

  if (existing) {
    logger.info(
      `Owner already exists (${existing.email}); leaving it unchanged.`,
    );
    return { created: false, email: existing.email };
  }

  const email = required('OWNER_EMAIL').toLowerCase();
  const password = required('OWNER_PASSWORD');
  const firstName = seedConfig.OWNER_FIRST_NAME?.trim() || 'Owner';
  const lastName = seedConfig.OWNER_LAST_NAME?.trim() || 'Account';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(ERROR_MESSAGES.OWNER_EMAIL_IS_NOT_A_VALID_EMAIL_ADDRESS);
  }
  const passwordError = validatePassword(password);
  if (passwordError) throw new Error(passwordError);

  const passwordHash = await hashPassword(password);
  const [row] = await executor
    .insert(staffUsers)
    .values({
      email,
      passwordHash,
      firstName,
      lastName,
      role: 'owner',
      isActive: true,
    })
    .returning({ id: staffUsers.id, email: staffUsers.email });

  logger.info(`Owner created: ${row!.email}`);
  logger.info('Two-factor remains unchanged. Set it up after signing in.');
  return { created: true, email: row!.email };
}

async function main(): Promise<void> {
  await runOwnerSeed();
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main()
    .then(async () => {
      await flushLogger();
      process.exit(0);
    })
    .catch(async (error) => {
      logger.error('scripts.seed.lib.create-owner.failed', { error: error });
      await flushLogger();
      process.exit(1);
    });
}
