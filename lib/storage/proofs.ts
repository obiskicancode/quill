import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { validateImageMagicBytes } from '@/lib/images/processor';
import { checkProofFile } from '@/schemas/checkout.schema';

import { createUploadStorage } from './destinations';

const MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

export class InvalidProofError extends Error {}

/** Checks actual bytes as well as the browser-supplied MIME type and size. */
export async function validateProofContents(
  file: File,
  body: Buffer,
): Promise<void> {
  const problem = checkProofFile(file);
  if (problem) throw new InvalidProofError(problem);
  if (file.type === 'application/pdf') {
    if (
      body.subarray(0, 5).toString() !== '%PDF-' ||
      !body.subarray(-1024).includes(Buffer.from('%%EOF'))
    )
      throw new InvalidProofError(ERROR_MESSAGES.PROOF_TYPE_INVALID);
  } else {
    const detected = validateImageMagicBytes(body);
    if (!detected.valid || detected.mimeType !== file.type)
      throw new InvalidProofError(ERROR_MESSAGES.PROOF_TYPE_INVALID);
    try {
      await sharp(body, { limitInputPixels: 40_000_000 }).stats();
    } catch {
      throw new InvalidProofError(
        ERROR_MESSAGES.THE_RECEIPT_IMAGE_IS_INVALID_OR_CORRUPTED,
      );
    }
  }
}

export function proofStorageConfigured(): boolean {
  try {
    return createUploadStorage('receipts').isConfigured();
  } catch {
    return false;
  }
}

export async function uploadProof(input: {
  reference: string;
  file: File;
}): Promise<string> {
  if (!proofStorageConfigured())
    throw new Error(ERROR_MESSAGES.PROOF_STORAGE_NOT_CONFIGURED);
  const problem = checkProofFile(input.file);
  if (problem) throw new InvalidProofError(problem);
  const body = Buffer.from(await input.file.arrayBuffer());
  await validateProofContents(input.file, body);
  const key = `proofs/${encodeURIComponent(input.reference)}/${randomUUID()}${MIME_EXT[input.file.type]}`;
  await createUploadStorage('receipts').putObject({
    key,
    body,
    contentType: input.file.type,
    contentLength: body.length,
  });
  return key;
}

export async function deleteProof(key: string): Promise<void> {
  await createUploadStorage('receipts').deleteObject(key);
}
