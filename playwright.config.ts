import { defineConfig, devices } from '@playwright/test';

import { config } from './config/environment';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  fullyParallel: true,
  forbidOnly: config.CI,
  retries: config.CI ? 2 : 0,
  workers: config.CI ? 2 : undefined,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
