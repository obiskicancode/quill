/** Public assets and private receipts use separate storage destinations. */
export type StorageScope = 'public' | 'private';

/** Explicit destination selected by the upload's purpose, never a global bucket. */
export interface StorageDestination {
  bucket: string;
  scope: StorageScope;
  publicBaseUrl?: string;
}

export interface StorageObject {
  key: string;
  body: Uint8Array;
  contentType: string;
  contentLength: number;
}

export interface StoredObject {
  body: Uint8Array;
  contentType?: string;
}

export interface StorageProviderAdapter {
  readonly id: string;
  isConfigured(): boolean;
  putObject(input: StorageObject): Promise<string | void>;
  getObject(key: string): Promise<StoredObject>;
  deleteObject(
    key: string,
    signal?: AbortSignal,
    versionId?: string,
  ): Promise<void>;
  listObjects?(
    prefix: string,
  ): AsyncIterable<{ key: string; lastModified: Date }>;
  publicUrl(key: string): string;
}

export type StorageProviderFactory = (
  destination: StorageDestination,
) => StorageProviderAdapter;
