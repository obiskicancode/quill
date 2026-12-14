import {
  DeleteObjectCommand,
  GetObjectCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';

import type { StorageDestination, StorageProviderAdapter } from '../provider';

/** Oracle Object Storage accessed through its S3-compatible API. */
function validOracleEndpoint(
  endpoint: string | undefined,
  region: string,
): boolean {
  if (!endpoint || !region) return false;
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.pathname === '/' || url.pathname === '') &&
      url.hostname.includes(`.compat.objectstorage.${region}.`) &&
      (url.hostname.endsWith('.oraclecloud.com') ||
        url.hostname.endsWith('.oci.customer-oci.com'))
    );
  } catch {
    return false;
  }
}
export function createOracleStorageProvider(
  destination: StorageDestination,
): StorageProviderAdapter {
  const settings = config.STORAGE.ORACLE;
  const { bucket, scope, publicBaseUrl } = destination;
  let client: S3Client | undefined;
  function getClient() {
    if (
      !bucket ||
      !validOracleEndpoint(settings.ENDPOINT, settings.REGION) ||
      !settings.ACCESS_KEY_ID?.trim() ||
      !settings.SECRET_ACCESS_KEY?.trim()
    )
      throw new Error(ERROR_MESSAGES.ORACLE_STORAGE_IS_NOT_CONFIGURED);
    return (client ??= new S3Client({
      region: settings.REGION,
      endpoint: settings.ENDPOINT,
      forcePathStyle: settings.FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: settings.ACCESS_KEY_ID,
        secretAccessKey: settings.SECRET_ACCESS_KEY,
      },
    }));
  }
  return {
    id: 'oracle',
    isConfigured: () =>
      Boolean(
        bucket &&
        validOracleEndpoint(settings.ENDPOINT, settings.REGION) &&
        !bucket.includes('/') &&
        settings.ACCESS_KEY_ID?.trim() &&
        settings.SECRET_ACCESS_KEY?.trim() &&
        (scope === 'private' ||
          (publicBaseUrl && bucket !== settings.BUCKETS.receipts)),
      ),
    async putObject(input) {
      if (!this.isConfigured())
        throw new Error(
          ERROR_MESSAGES.ORACLE_STORAGE_IS_NOT_CONFIGURED_FOR_THIS_UPLOAD,
        );
      const uploaded = await getClient().send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
          ContentLength: input.contentLength,
          CacheControl:
            scope === 'private'
              ? 'private, no-store'
              : 'public, max-age=31536000, immutable',
        }),
      );
      return uploaded.VersionId;
    },
    async getObject(key) {
      const result = await getClient().send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      if (!result.Body) throw new Error(ERROR_MESSAGES.STORAGE_OBJECT_IS_EMPTY);
      return {
        body: await result.Body.transformToByteArray(),
        contentType: result.ContentType,
      };
    },
    async deleteObject(key, signal, versionId) {
      await getClient().send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key,
          VersionId: versionId,
        }),
        { abortSignal: signal },
      );
    },
    async *listObjects(prefix) {
      for await (const page of paginateListObjectsV2(
        { client: getClient(), pageSize: 1000 },
        { Bucket: bucket, Prefix: prefix },
        { abortSignal: AbortSignal.timeout(60_000) },
      )) {
        for (const entry of page.Contents ?? []) {
          if (entry.Key && entry.LastModified) {
            yield { key: entry.Key, lastModified: entry.LastModified };
          }
        }
      }
    },
    publicUrl(key) {
      if (scope !== 'public' || !this.isConfigured())
        throw new Error(ERROR_MESSAGES.PUBLIC_STORAGE_IS_NOT_CONFIGURED);
      return `${publicBaseUrl!.replace(/\/+$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;
    },
  };
}
