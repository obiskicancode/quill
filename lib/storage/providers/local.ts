import {
  mkdir,
  readdir,
  readFile,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import { config } from '@/config';
import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';

import type { StorageDestination, StorageProviderAdapter } from '../provider';

/** Development storage: private receipts stay outside the public directory. */
export function createLocalStorageProvider({
  scope,
}: StorageDestination): StorageProviderAdapter {
  const root =
    scope === 'private'
      ? path.join(process.cwd(), '.uploads', 'private')
      : path.join(process.cwd(), '.uploads', 'public');
  function target(key: string) {
    if (!config.STORAGE.LOCAL_ENABLED)
      throw new Error(
        ERROR_MESSAGES.LOCAL_UPLOADS_ARE_ONLY_AVAILABLE_IN_DEVELOPMENT,
      );
    const filename = path.resolve(root, key);
    if (!filename.startsWith(`${root}${path.sep}`))
      throw new Error(ERROR_MESSAGES.INVALID_UPLOAD_KEY);
    return filename;
  }
  return {
    id: 'local',
    isConfigured: () => config.STORAGE.LOCAL_ENABLED,
    async putObject(input) {
      const filename = target(input.key);
      await mkdir(path.dirname(filename), { recursive: true });
      await writeFile(filename, input.body);
    },
    async getObject(key) {
      return { body: await readFile(target(key)) };
    },
    async deleteObject(key) {
      await unlink(target(key)).catch((error) => {
        if (error.code !== ERROR_CODES.FILE_NOT_FOUND) throw error;
      });
    },
    async *listObjects(prefix) {
      const entries = await readdir(target(prefix), {
        withFileTypes: true,
      }).catch((error) => {
        if (error.code === ERROR_CODES.FILE_NOT_FOUND) return [];
        throw error;
      });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const key = prefix + entry.name;
        const item = await stat(target(key)).catch((error) => {
          if (error.code === ERROR_CODES.FILE_NOT_FOUND) return null;
          throw error;
        });
        if (item) yield { key, lastModified: item.mtime };
      }
    },
    publicUrl(key) {
      if (scope !== 'public')
        throw new Error(ERROR_MESSAGES.PRIVATE_RECEIPTS_HAVE_NO_PUBLIC_URL);
      target(key);
      return `/uploads/${key.split('/').map(encodeURIComponent).join('/')}`;
    },
  };
}
