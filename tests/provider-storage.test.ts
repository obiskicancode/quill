import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';

import { GET as serveLocalUpload } from '@/app/uploads/[...key]/route';
import { config } from '@/config';
import {
  createPaymentProvider,
  isPaymentProviderAvailable,
  tryGetPaymentProvider,
} from '@/lib/payments/factory';
import { deletePublicAsset, uploadPublicAsset } from '@/lib/storage/assets';
import {
  createUploadStorage,
  uploadDestination,
} from '@/lib/storage/destinations';
import {
  createStorageProvider,
  isStorageProviderAvailable,
  registerStorageProvider,
} from '@/lib/storage/factory';
import {
  InvalidProofError,
  uploadProof,
  validateProofContents,
} from '@/lib/storage/proofs';
import type { StorageDestination, StorageObject } from '@/lib/storage/provider';
import { createLocalStorageProvider } from '@/lib/storage/providers/local';
import { createOracleStorageProvider } from '@/lib/storage/providers/oracle';
import {
  isGeneratedPublicImageKey,
  referencedPublicImageKeys,
} from '@/lib/storage/public-image-keys';

const privateDestination: StorageDestination = {
  bucket: 'receipts',
  scope: 'private',
};
const fileOf = (body: Buffer, type: string) =>
  new File([new Uint8Array(body)], 'receipt', { type });

test('safe payment lookups catch invalid configured IDs and missing adapters', () => {
  const original = config.PAYMENT.PROVIDER;
  try {
    config.PAYMENT.PROVIDER = 'unknown';
    assert.equal(tryGetPaymentProvider(), null);
    assert.equal(isPaymentProviderAvailable(), false);
    config.PAYMENT.PROVIDER = 'stripe';
    assert.equal(isPaymentProviderAvailable(), false);
    assert.equal(createPaymentProvider('paystack').id, 'paystack');
  } finally {
    config.PAYMENT.PROVIDER = original;
  }
});

test('storage normalizes IDs and rejects unknown and inherited names', () => {
  assert.equal(
    createStorageProvider(privateDestination, ' ORACLE ').id,
    'oracle',
  );
  assert.equal(
    isStorageProviderAvailable(privateDestination, 'toString'),
    false,
  );
  assert.throws(() => createStorageProvider(privateDestination, 'constructor'));
});

test('image cleanup recognizes generated public keys without claiming other uploads', () => {
  const logo = 'brand/logo-123456789012345678901234.webp';
  const uuid = 'a2accd91-fbd3-49a8-8520-0123456789ab';
  const thumb = `gallery/gallery-${uuid}-thumb.webp`;
  const cover = `rooms/${uuid}-0123456789ab.webp`;
  for (const key of [logo, thumb, cover])
    assert.equal(isGeneratedPublicImageKey(key), true);
  for (const key of [
    'brand/custom.webp',
    'proofs/test.png',
    `other/${logo}`,
    logo + '.txt',
  ]) {
    assert.equal(isGeneratedPublicImageKey(key), false);
  }

  const text = JSON.stringify({
    image: '/uploads/' + logo,
    bodyMarkdown: `[Preview](https://cdn.example.test/${thumb}?v=1)`,
    other: [
      'https://old-cdn.example.test/' + cover,
      '/uploads/brand/custom.webp',
    ],
  });
  assert.deepEqual([...referencedPublicImageKeys(text)], [logo, thumb, cover]);
});

test('Oracle routes each upload, read and deletion to the explicit purpose bucket', async () => {
  const original = { ...config.STORAGE.ORACLE };
  const originalProvider = config.STORAGE.PROVIDER;
  const commands: { input: Record<string, unknown> }[] = [];
  const send = S3Client.prototype.send;
  S3Client.prototype.send = (async (command: {
    input: Record<string, unknown>;
  }) => {
    commands.push(command);
    return {
      Body: { transformToByteArray: async () => new Uint8Array([1, 2]) },
      ContentType: 'application/pdf',
    };
  }) as typeof send;
  try {
    config.STORAGE.PROVIDER = 'oracle';
    Object.assign(config.STORAGE.ORACLE, {
      BUCKETS: {
        receipts: 'receipts',
        brand: 'branding',
        rooms: 'room-images',
        gallery: 'gallery-images',
      },
      PUBLIC_BASE_URLS: {
        brand: 'https://cdn.example.com/brand',
        rooms: 'https://cdn.example.com/rooms',
        gallery: 'https://cdn.example.com/gallery',
      },
      ENDPOINT:
        'https://namespace.compat.objectstorage.eu-frankfurt-1.oraclecloud.com',
      REGION: 'eu-frankfurt-1',
      ACCESS_KEY_ID: 'test',
      SECRET_ACCESS_KEY: 'test',
    });
    const pdf = Buffer.from('%PDF-1.7\nreceipt\n%%EOF');
    const key = await uploadProof({
      reference: 'QUILL-123',
      file: fileOf(pdf, 'application/pdf'),
    });
    assert.match(key, /^proofs\/QUILL-123\/[a-f0-9-]+\.pdf$/);
    for (const purpose of ['brand', 'rooms', 'gallery'] as const) {
      const url = await uploadPublicAsset(
        purpose,
        `${purpose}/test.webp`,
        new Uint8Array([2]),
        'image/webp',
      );
      assert.equal(
        url,
        `https://cdn.example.com/${purpose}/${purpose}/test.webp`,
      );
    }
    assert.deepEqual(
      commands.map((command) => command.input.Bucket),
      ['receipts', 'branding', 'room-images', 'gallery-images'],
    );
    assert.equal(commands[0].input.CacheControl, 'private, no-store');
    assert.equal(commands[0].input.ContentType, 'application/pdf');
    assert.throws(() => createUploadStorage('receipts').publicUrl(key));
    assert.deepEqual(
      (await createUploadStorage('receipts').getObject(key)).body,
      new Uint8Array([1, 2]),
    );
    assert.equal(commands[4].input.Bucket, 'receipts');
    await createUploadStorage('receipts').deleteObject(key);
    assert.equal(commands[5].input.Bucket, 'receipts');
    await deletePublicAsset('https://cdn.example.com/rooms/rooms/test.webp');
    assert.equal(commands[6].input.Bucket, 'room-images');
    assert.equal(commands[6].input.Key, 'rooms/test.webp');
    await createOracleStorageProvider({
      bucket: 'explicit-destination',
      scope: 'private',
    }).putObject({
      key: 'test',
      body: new Uint8Array([1]),
      contentType: 'application/pdf',
      contentLength: 1,
    });
    assert.equal(commands[7].input.Bucket, 'explicit-destination');
    await deletePublicAsset(
      'https://cdn.example.com/rooms/rooms/test.webp',
      undefined,
      'test-version',
    );
    assert.equal(commands[8].input.VersionId, 'test-version');
    assert.equal(commands[8].input.Bucket, 'room-images');
    config.STORAGE.ORACLE.BUCKETS.brand = 'receipts';
    assert.throws(() => createUploadStorage('brand'), /separate Oracle bucket/);
    assert.throws(
      () => createUploadStorage('receipts'),
      /separate Oracle bucket/,
    );
    assert.equal(
      createOracleStorageProvider({
        bucket: 'receipts',
        scope: 'public',
        publicBaseUrl: 'https://cdn.example.com',
      }).isConfigured(),
      false,
    );
    config.STORAGE.ORACLE.BUCKETS.brand = 'branding';
    config.STORAGE.ORACLE.BUCKETS.rooms = undefined;
    assert.equal(createUploadStorage('rooms').isConfigured(), false);
    assert.equal(
      createOracleStorageProvider({
        bucket: 'bucket/folder',
        scope: 'private',
      }).isConfigured(),
      false,
    );
    config.STORAGE.ORACLE.ENDPOINT =
      'https://example.storage.supabase.co/storage/v1/s3';
    assert.equal(
      createOracleStorageProvider(privateDestination).isConfigured(),
      false,
    );
  } finally {
    S3Client.prototype.send = send;
    config.STORAGE.PROVIDER = originalProvider;
    Object.assign(config.STORAGE.ORACLE, original);
  }
});

test('development uploads round-trip and keep receipts outside public serving', async () => {
  const cwd = process.cwd();
  const originalProvider = config.STORAGE.PROVIDER;
  const originalLocal = config.STORAGE.LOCAL_ENABLED;
  const directory = await mkdtemp(path.join(os.tmpdir(), 'quill-storage-'));
  try {
    process.chdir(directory);
    config.STORAGE.LOCAL_ENABLED = true;
    config.STORAGE.PROVIDER = 'local';
    const url = await uploadPublicAsset(
      'rooms',
      'rooms/test.webp',
      new Uint8Array([1, 2]),
      'image/webp',
    );
    assert.equal(url, '/uploads/rooms/test.webp');
    const storage = createUploadStorage('rooms');
    assert.deepEqual(
      Array.from((await storage.getObject('rooms/test.webp')).body),
      [1, 2],
    );
    await assert.rejects(storage.getObject('../secret'));
    const pdf = Buffer.from('%PDF-1.7\nreceipt\n%%EOF');
    const key = await uploadProof({
      reference: 'QUILL-123',
      file: fileOf(pdf, 'application/pdf'),
    });
    assert.deepEqual(
      Buffer.from((await createUploadStorage('receipts').getObject(key)).body),
      pdf,
    );
    assert.throws(() => createUploadStorage('receipts').publicUrl(key));
    const response = await serveLocalUpload(
      new Request('https://example.com/uploads/rooms/test.webp'),
      { params: Promise.resolve({ key: ['rooms', 'test.webp'] }) },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(
      Array.from(new Uint8Array(await response.arrayBuffer())),
      [1, 2],
    );
    const privateResponse = await serveLocalUpload(
      new Request('https://example.com/uploads/' + key),
      { params: Promise.resolve({ key: key.split('/') }) },
    );
    assert.equal(privateResponse.status, 404);
    await deletePublicAsset(url);
    await assert.rejects(storage.getObject('rooms/test.webp'));
  } finally {
    process.chdir(cwd);
    config.STORAGE.LOCAL_ENABLED = originalLocal;
    config.STORAGE.PROVIDER = originalProvider;
    await rm(directory, { recursive: true, force: true });
  }
});

test('production cannot create, read, write, delete or serve local uploads', async () => {
  const originalLocal = config.STORAGE.LOCAL_ENABLED;
  const originalProvider = config.STORAGE.PROVIDER;
  try {
    config.STORAGE.LOCAL_ENABLED = false;
    config.STORAGE.PROVIDER = 'local';
    assert.throws(
      () => createUploadStorage('rooms'),
      /only available in development/,
    );
    const local = createLocalStorageProvider(uploadDestination('rooms'));
    assert.equal(local.isConfigured(), false);
    await assert.rejects(
      local.putObject({
        key: 'rooms/test.webp',
        body: new Uint8Array([1]),
        contentLength: 1,
        contentType: 'image/webp',
      }),
    );
    await assert.rejects(local.getObject('rooms/test.webp'));
    await assert.rejects(local.deleteObject('rooms/test.webp'));
    assert.throws(() => local.publicUrl('rooms/test.webp'));
    const response = await serveLocalUpload(
      new Request('https://example.com/uploads/rooms/test.webp'),
      { params: Promise.resolve({ key: ['rooms', 'test.webp'] }) },
    );
    assert.equal(response.status, 404);
  } finally {
    config.STORAGE.LOCAL_ENABLED = originalLocal;
    config.STORAGE.PROVIDER = originalProvider;
  }
});

test('receipt validation rejects spoofed, corrupt, empty and oversized files', async () => {
  const png = await sharp({
    create: { width: 2, height: 2, channels: 3, background: 'white' },
  })
    .png()
    .toBuffer();
  await validateProofContents(fileOf(png, 'image/png'), png);
  await assert.rejects(
    validateProofContents(fileOf(png, 'image/jpeg'), png),
    InvalidProofError,
  );
  const fake = Buffer.from('<html>not a receipt</html>');
  await assert.rejects(
    validateProofContents(fileOf(fake, 'image/png'), fake),
    InvalidProofError,
  );
  await assert.rejects(
    validateProofContents(
      fileOf(png.subarray(0, 20), 'image/png'),
      png.subarray(0, 20),
    ),
    InvalidProofError,
  );
  await assert.rejects(
    validateProofContents(
      fileOf(Buffer.alloc(0), 'application/pdf'),
      Buffer.alloc(0),
    ),
    InvalidProofError,
  );
  const huge = Buffer.alloc(5 * 1024 * 1024 + 1);
  await assert.rejects(
    validateProofContents(fileOf(huge, 'application/pdf'), huge),
    InvalidProofError,
  );
  await assert.rejects(
    validateProofContents(fileOf(fake, 'application/pdf'), fake),
    InvalidProofError,
  );
});

test('receipt extension comes from validated MIME and the adapter receives its destination', async () => {
  const original = config.STORAGE.PROVIDER;
  const writes: StorageObject[] = [];
  registerStorageProvider(' TEST-PROOFS ', (destination) => {
    assert.equal(destination.scope, 'private');
    assert.deepEqual(destination, uploadDestination('receipts'));
    return {
      id: 'test-proofs',
      isConfigured: () => true,
      putObject: async (input) => {
        writes.push(input);
      },
      getObject: async () => ({ body: new Uint8Array() }),
      deleteObject: async () => {},
      publicUrl: () => {
        throw new Error('private');
      },
    };
  });
  try {
    config.STORAGE.PROVIDER = ' TEST-PROOFS ';
    const body = Buffer.from('%PDF-1.7\nreceipt\n%%EOF');
    const key = await uploadProof({
      reference: 'QUILL-123',
      file: new File([new Uint8Array(body)], 'malicious.html', {
        type: 'application/pdf',
      }),
    });
    assert.match(key, /^proofs\/QUILL-123\/[a-f0-9-]+\.pdf$/);
    await assert.rejects(
      uploadProof({
        reference: 'QUILL-123',
        file: fileOf(Buffer.from('bad'), 'application/pdf'),
      }),
      InvalidProofError,
    );
    assert.equal(writes.length, 1);
  } finally {
    config.STORAGE.PROVIDER = original;
  }
});
