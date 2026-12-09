/** Seed scripts may override these values before running a seed. */
export const seedConfig = {
  get DATABASE_URL() {
    return process.env.DATABASE_URL;
  },
  get NODE_ENV() {
    return process.env.NODE_ENV;
  },
  get OWNER_EMAIL() {
    return process.env.OWNER_EMAIL;
  },
  get OWNER_PASSWORD() {
    return process.env.OWNER_PASSWORD;
  },
  get OWNER_FIRST_NAME() {
    return process.env.OWNER_FIRST_NAME;
  },
  get OWNER_LAST_NAME() {
    return process.env.OWNER_LAST_NAME;
  },
  get DEMO_OWNER_PASSWORD() {
    return process.env.DEMO_OWNER_PASSWORD;
  },
  get DEMO_MANAGER_PASSWORD() {
    return process.env.DEMO_MANAGER_PASSWORD;
  },
  get DEMO_RECEPTION_PASSWORD() {
    return process.env.DEMO_RECEPTION_PASSWORD;
  },
  get DEMO_DB_HOST_ALLOWLIST() {
    return process.env.DEMO_DB_HOST_ALLOWLIST;
  },
  get SEED_NOW() {
    return process.env.SEED_NOW;
  },
  get SEED_RANDOM_SEED() {
    return process.env.SEED_RANDOM_SEED;
  },
  get E2E_OWNER_EMAIL() {
    return process.env.E2E_OWNER_EMAIL;
  },
  get E2E_OWNER_PASSWORD() {
    return process.env.E2E_OWNER_PASSWORD;
  },
  get E2E_TEMPLATE_DATABASE_URL() {
    return process.env.E2E_TEMPLATE_DATABASE_URL;
  },
};
