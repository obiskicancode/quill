import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { getAccess } from '@/lib/booking/session';
import {
  recordTransferProof,
  type TransferProofOutcome,
} from '@/lib/booking/store';
import { loadReservation } from '@/lib/booking/view';
import { sameOrigin } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp } from '@/lib/http/request';
import { logger } from '@/lib/logger';
import { requireManage } from '@/lib/manage/auth';
import { rateLimit } from '@/lib/rate-limit';
import {
  deleteProof,
  InvalidProofError,
  proofStorageConfigured,
  uploadProof,
} from '@/lib/storage/proofs';
import { checkProofFile } from '@/schemas/checkout.schema';
import type { ApiError } from '@/types/checkout.types';

const fail = (status: number, error: ApiError) =>
  apiFail(status, error.message, error);

type ProofFailure = Extract<TransferProofOutcome, { ok: false }>['reason'];

function proofFailure(reason: ProofFailure) {
  switch (reason) {
    case 'reservation_not_found':
      return fail(404, {
        code: ERROR_CODES.NOT_FOUND,
        message: ERROR_MESSAGES.RESERVATION_NOT_FOUND,
      });
    case 'hold_expired':
      return fail(410, {
        code: ERROR_CODES.HOLD_EXPIRED,
        message: ERROR_MESSAGES.HOLD_EXPIRED,
      });
    case 'change_not_awaiting_transfer':
      return fail(409, {
        code: ERROR_CODES.VALIDATION,
        message: ERROR_MESSAGES.CHANGE_NOT_AWAITING_TRANSFER,
      });
    case 'not_awaiting_transfer':
      return fail(409, {
        code: ERROR_CODES.VALIDATION,
        message: ERROR_MESSAGES.RESERVATION_NOT_AWAITING_TRANSFER,
      });
  }
}

/** Receives the bank-transfer receipt (JPG, PNG, WebP or PDF, up to 5 MB) and records it against the pending payment. */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ reference: string }> },
) {
  const { reference } = await ctx.params;
  const client = clientIp(req) ?? 'local';
  if (!(await rateLimit(`proof:${client}`, 10, 60_000)).allowed)
    return fail(429, {
      code: ERROR_CODES.RATE_LIMITED,
      message: ERROR_MESSAGES.RATE_LIMITED,
    });

  if (!sameOrigin(req))
    return fail(403, {
      code: ERROR_CODES.UNAUTHORIZED,
      message: ERROR_MESSAGES.SESSION_EXPIRED,
    });
  const changeId = new URL(req.url).searchParams.get('change');
  if (changeId) {
    const auth = await requireManage(req, reference);
    if (!auth.ok) return auth.res;
  } else if (!(await getAccess(reference))) {
    return fail(401, {
      code: ERROR_CODES.UNAUTHORIZED,
      message: ERROR_MESSAGES.SESSION_EXPIRED,
    });
  }

  const reservation = await loadReservation(reference);
  if (!reservation) return proofFailure('reservation_not_found');
  if (changeId) {
    const change = reservation.pendingChange;
    if (
      !change ||
      change.changeId !== changeId ||
      change.status !== 'awaiting_transfer'
    )
      return proofFailure('change_not_awaiting_transfer');
  } else {
    if (reservation.status === 'expired') return proofFailure('hold_expired');
    if (reservation.status !== 'awaiting_transfer')
      return proofFailure('not_awaiting_transfer');
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File))
    return fail(422, {
      code: ERROR_CODES.BAD_FILE,
      message: ERROR_MESSAGES.CHOOSE_RECEIPT,
    });
  const problem = checkProofFile(file);
  if (problem)
    return fail(422, { code: ERROR_CODES.BAD_FILE, message: problem });
  if (!proofStorageConfigured())
    return fail(503, {
      code: ERROR_CODES.UNAVAILABLE,
      message: ERROR_MESSAGES.RECEIPT_UPLOADS_UNAVAILABLE,
    });

  let storageKey: string | undefined;
  try {
    storageKey = await uploadProof({ reference, file });
    const outcome = await recordTransferProof({
      reference,
      reservationId: reservation.id,
      changeId,
      storageKey,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    if (!outcome.ok) {
      await cleanupProof(storageKey);
      return proofFailure(outcome.reason);
    }
    return apiOk(changeId ? { ok: true } : outcome.status);
  } catch (error) {
    if (storageKey) await cleanupProof(storageKey);
    if (error instanceof InvalidProofError)
      return fail(422, { code: ERROR_CODES.BAD_FILE, message: error.message });
    logger.error('api.request_failed', {
      error,
      route: '/api/reservations/[reference]/transfer-proof',
      operation: 'POST',
    });
    return fail(502, {
      code: ERROR_CODES.SERVER,
      message: ERROR_MESSAGES.RECEIPT_STORAGE_FAILED,
    });
  }
}

async function cleanupProof(key: string) {
  try {
    await deleteProof(key);
  } catch (error) {
    logger.error('storage.proof_cleanup_failed', { error });
  }
}
