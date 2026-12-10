import { testConfig } from '@/config/testing';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { logger } from '@/lib/logger';

import { verifyRecovery } from './lib/verify-recovery';

const url = testConfig.REMEDIATION_TEST_DATABASE_URL;
const container = testConfig.RECOVERY_TEST_CONTAINER;
if (!url || !container)
  throw new Error(
    ERROR_MESSAGES.EXPLICIT_DISPOSABLE_DATABASE_URL_AND_RECOVERY_TEST_CONTAINER_ARE_REQUIRED,
  );
verifyRecovery(url, container)
  .then((result) => logger.info('recovery.verified', result))
  .catch((error) => {
    logger.error('recovery.failed', { error });
    process.exitCode = 1;
  });
