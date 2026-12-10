import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { findReservationProof } from '@/lib/db/repositories/proofs.repo';
import { logProofViewAudit } from '@/lib/db/repositories/reservations.repo';
import { apiFail } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { createUploadStorage } from '@/lib/storage/destinations';
import { PROOF_TYPES } from '@/schemas/checkout.schema';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'payments.view' });
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const url = new URL(request.url);
  const paymentId = url.searchParams.get('paymentId') ?? undefined;
  if (
    !z.uuid().safeParse(id).success ||
    (paymentId && !z.uuid().safeParse(paymentId).success)
  )
    return apiFail(
      400,
      ERROR_MESSAGES.INVALID_RESERVATION_OR_PAYMENT_ID,
      undefined,
      {
        noCache: true,
      },
    );
  try {
    const row = await findReservationProof(id, paymentId);
    if (!row)
      return apiFail(404, ERROR_MESSAGES.RECEIPT_NOT_FOUND, undefined, {
        noCache: true,
      });
    const object = await createUploadStorage('receipts').getObject(
      row.proof.storageKey,
    );
    await logProofViewAudit(id, guard.context.user.id, row.paymentId);
    const type =
      PROOF_TYPES.find((type) => type === row.proof.mimeType) ??
      'application/octet-stream';
    const extension =
      type === 'application/pdf'
        ? 'pdf'
        : type === 'image/jpeg'
          ? 'jpg'
          : type === 'image/png'
            ? 'png'
            : type === 'image/webp'
              ? 'webp'
              : 'bin';
    return new Response(new Uint8Array(object.body), {
      headers: {
        'Content-Type': type,
        'Content-Disposition': `${url.searchParams.has('download') ? 'attachment' : 'inline'}; filename="receipt.${extension}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
      },
    });
  } catch (error) {
    logger.error('storage.proof_read_failed', { error });
    return apiFail(
      502,
      ERROR_MESSAGES.RECEIPT_STORAGE_IS_UNAVAILABLE,
      undefined,
      {
        noCache: true,
      },
    );
  }
}
