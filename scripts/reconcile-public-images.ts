import { closeDb, db } from '@/db';
import { publicImageCleanup } from '@/db/schema';
import { logger } from '@/lib/logger';
import {
  createUploadStorage,
  PUBLIC_UPLOAD_PURPOSES,
} from '@/lib/storage/destinations';
import {
  isGeneratedPublicImageKey,
  publicImageUploadGraceMs,
} from '@/lib/storage/public-image-keys';
import { readPublicImageReferences } from '@/lib/storage/public-image-references';

async function reconcilePublicImages() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) {
    throw new Error('Usage: pnpm images:reconcile [--apply]');
  }
  const apply = args[0] === '--apply';
  const cutoff = Date.now() - publicImageUploadGraceMs;
  const referenced = await readPublicImageReferences(db);

  for (const purpose of PUBLIC_UPLOAD_PURPOSES) {
    const storage = createUploadStorage(purpose);
    if (!storage.isConfigured() || !storage.listObjects) continue;

    let count = 0;
    const candidates: { url: string }[] = [];
    async function enqueue() {
      if (!apply || !candidates.length) return;
      await db
        .insert(publicImageCleanup)
        .values(candidates)
        .onConflictDoNothing();
      candidates.length = 0;
    }

    for await (const { key, lastModified } of storage.listObjects(
      `${purpose}/`,
    )) {
      if (
        lastModified.getTime() > cutoff ||
        !isGeneratedPublicImageKey(key) ||
        referenced.has(key)
      )
        continue;

      count++;
      if (apply) {
        candidates.push({ url: storage.publicUrl(key) });
        if (candidates.length >= 100) await enqueue();
      }
    }
    await enqueue();
    process.stdout.write(
      `${purpose} ${count} unused object(s)${apply ? ' submitted for cleanup' : ''}\n`,
    );
  }
}

reconcilePublicImages()
  .catch((error) => {
    logger.error('storage.public_image_reconciliation_failed', { error });
    process.exitCode = 1;
  })
  .finally(closeDb);
