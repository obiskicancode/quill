import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';

import type {
  StorageDestination,
  StorageProviderAdapter,
  StorageProviderFactory,
} from './provider';
import { createLocalStorageProvider } from './providers/local';
import { createOracleStorageProvider } from './providers/oracle';

const registry = new Map<string, StorageProviderFactory>();
const builtins: Record<string, StorageProviderFactory> = {
  oracle: createOracleStorageProvider,
  local: createLocalStorageProvider,
};

/** Add a storage provider at runtime (or from a module imported at startup). */
export function registerStorageProvider(
  id: string,
  factory: StorageProviderFactory,
): void {
  registry.set(id.trim().toLowerCase(), factory);
}

/**
 * Storage-provider registry and selection. Providers register a factory; the
 * active provider comes from config and is cached by callers where useful.
 */

export function getActiveStorageProviderId(): string {
  return config.STORAGE.PROVIDER.trim().toLowerCase();
}

/** Creates the requested provider adapter, throwing when it is not registered. */
export function createStorageProvider(
  destination: StorageDestination,
  id: string = getActiveStorageProviderId(),
): StorageProviderAdapter {
  id = id.trim().toLowerCase();
  if (id === 'local' && !config.STORAGE.LOCAL_ENABLED)
    throw new Error(
      ERROR_MESSAGES.LOCAL_UPLOADS_ARE_ONLY_AVAILABLE_IN_DEVELOPMENT,
    );
  const factory =
    registry.get(id) ??
    (Object.hasOwn(builtins, id) ? builtins[id] : undefined);
  if (!factory)
    throw new Error(ERROR_MESSAGES.STORAGE_PROVIDER_ADAPTER_MISSING(id));
  return factory(destination);
}

/** True when the provider and this upload destination are configured. */
export function isStorageProviderAvailable(
  destination: StorageDestination,
  id?: string,
): boolean {
  try {
    return createStorageProvider(destination, id).isConfigured();
  } catch {
    return false;
  }
}
