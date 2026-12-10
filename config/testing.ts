export const testConfig = {
  get REMEDIATION_TEST_DATABASE_URL() {
    return process.env.REMEDIATION_TEST_DATABASE_URL;
  },
  get SEED_TEST_DATABASE_URL() {
    return process.env.SEED_TEST_DATABASE_URL;
  },
  get DATABASE_URL() {
    return process.env.DATABASE_URL;
  },
  get RECOVERY_TEST_CONTAINER() {
    return process.env.RECOVERY_TEST_CONTAINER;
  },
  get TASK_TEST_DATABASE_URL() {
    return process.env.TASK_TEST_DATABASE_URL;
  },
  get REDIS_TEST_URL() {
    return process.env.REDIS_TEST_URL;
  },
  get E2E_TEMPLATE_DATABASE_URL() {
    return process.env.E2E_TEMPLATE_DATABASE_URL;
  },
  get REMEDIATION_VERBOSE() {
    return process.env.REMEDIATION_VERBOSE;
  },
};

/** Copy the current environment when launching an isolated child process. */
export function subprocessEnvironment(): NodeJS.ProcessEnv {
  return { ...process.env };
}
