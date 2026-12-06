import { NextRequest } from 'next/server';
import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { findReservationProof } from '@/lib/db/repositories/proofs.repo';
import { logProofViewAudit } from '@/lib/db/repositories/reservations.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'payments.view' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (!id) return apiFail(400, ERROR_MESSAGES.MISSING_RESERVATION_ID_PERIOD);

  try {
    const body = z
      .object({ paymentId: z.uuid().optional() })
      .safeParse(await request.json().catch(() => ({})));
    if (!z.uuid().safeParse(id).success || !body.success)
      return apiFail(400, 'Invalid reservation or payment ID.');
    const proof = await findReservationProof(id, body.data.paymentId);
    if (!proof) return apiFail(404, 'Receipt not found.');
    await logProofViewAudit(id, guard.context.user.id, proof.paymentId);
    return apiOk({ logged: true });
  } catch (error) {
    logger.error('Failed to log proof view audit:', { error: error });
    return apiFail(500, ERROR_MESSAGES.FAILED_TO_LOG_AUDIT);
  }
}
