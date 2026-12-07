/** E2E templates never inherit the application's real owner credentials. */
export function e2eSeedEnvironment(
  env: Readonly<Partial<NodeJS.ProcessEnv>>,
): Record<string, string> {
  return {
    OWNER_EMAIL: env.E2E_OWNER_EMAIL?.trim() || 'e2e.owner@example.test',
    OWNER_PASSWORD: env.E2E_OWNER_PASSWORD?.trim() || 'E2eOwner!Passw0rd',
    OWNER_FIRST_NAME: 'E2E',
    OWNER_LAST_NAME: 'Owner',
    NOTIFICATION_RECIPIENT_EMAIL:
      env.E2E_NOTIFICATION_RECIPIENT_EMAIL?.trim() || 'e2e@example.test',
  };
}
