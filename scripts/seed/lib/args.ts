import { seedConfig } from '@/config/seed';
import { ERROR_MESSAGES } from '@/constants/error-messages';

export const DEMO_OVERRIDE_FLAG = '--i-understand-this-is-demo-data';

export function hasFlag(argv: string[], flag: string): boolean {
  return argv.includes(flag);
}

export function requiredEnv(name: string): string {
  const value = seedConfig[name as keyof typeof seedConfig]?.trim();
  if (!value)
    throw new Error(ERROR_MESSAGES.ENVIRONMENT_VARIABLE_REQUIRED(name));
  return value;
}

export function optionalEnv(name: string): string | undefined {
  const value = seedConfig[name as keyof typeof seedConfig]?.trim();
  return value || undefined;
}
