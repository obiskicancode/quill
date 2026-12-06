import { logger } from '@/lib/logger';

import { verifyRecovery } from './lib/verify-recovery';

const url = process.env.REMEDIATION_TEST_DATABASE_URL;
const container = process.env.RECOVERY_TEST_CONTAINER;
if (!url || !container)
  throw new Error(
    'Explicit disposable database URL and RECOVERY_TEST_CONTAINER are required',
  );
verifyRecovery(url, container)
  .then((result) => logger.info('recovery.verified', result))
  .catch((error) => {
    logger.error('recovery.failed', { error });
    process.exitCode = 1;
  });
