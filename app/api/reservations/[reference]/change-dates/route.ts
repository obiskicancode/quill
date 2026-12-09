import { createHash } from 'node:crypto';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { buildGuestReservation } from '@/lib/booking/view';
import { zonedClock } from '@/lib/dates';
import {
  getIdempotencyRecord,
  setIdempotency,
} from '@/lib/db/repositories/idempotency.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { commitChange } from '@/lib/manage/actions';
import {
  manageError,
  manageOpts,
  replayKey,
  requireManage,
} from '@/lib/manage/auth';
import { guestReservationCommand } from '@/lib/manage/command';
import { fieldErrorsFrom } from '@/schemas/checkout.schema';
import { changeDatesRequestSchema } from '@/schemas/manage.schema';

/**
 * Confirms the new dates from a quote. Re-checks the rules, availability and price on the server. If more must be paid
 * it returns payment_required and holds the new dates while the old dates stay valid; the guest then pays through
 * the same payment endpoint as checkout. Idempotent: a repeat with the same key changes nothing.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ reference: string }> },
) {
  const { reference } = await ctx.params;
  const auth = await requireManage(req, reference);
  if (!auth.ok) return auth.res;

  const parsed = changeDatesRequestSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success)
    return manageError(422, {
      code: ERROR_CODES.VALIDATION,
      message: ERROR_MESSAGES.REQUEST_MISSING_DETAILS,
      fieldErrors: fieldErrorsFrom(parsed.error),
    });
  const { idempotencyKey, quoteId } = parsed.data;

  const requestHash = createHash('sha256')
    .update(JSON.stringify(parsed.data))
    .digest('hex');

  return guestReservationCommand(reference, async (r, tx) => {
    if (!r)
      return manageError(404, {
        code: ERROR_CODES.NOT_FOUND,
        message: ERROR_MESSAGES.BOOKING_NOT_FOUND,
      });
    const opts = await manageOpts(reference);
    const respond = async (status: 'completed' | 'payment_required') =>
      apiOk(
        {
          status,
          view: await buildGuestReservation(r, 'verified', { manage: opts }),
        },
        { noCache: true },
      );

    const key = replayKey('chg:' + reference, idempotencyKey);
    const earlier = await getIdempotencyRecord(key, tx);
    if (earlier && earlier.requestHash !== requestHash)
      return manageError(409, {
        code: ERROR_CODES.NOT_ALLOWED,
        message:
          ERROR_MESSAGES.THIS_REQUEST_KEY_WAS_ALREADY_USED_FOR_DIFFERENT_DETAILS,
      });
    if (earlier?.response)
      return respond(
        (earlier.response as { status: 'completed' | 'payment_required' })
          .status,
      );

    const outcome = await commitChange(
      r,
      quoteId,
      zonedClock(new Date(), r.snapshot.times.timeZone),
      tx,
    );
    if (outcome.status === 'not_allowed')
      return manageError(409, {
        code: ERROR_CODES.NOT_ALLOWED,
        message: outcome.reason,
      });
    if (outcome.status === 'stale')
      return apiFail(
        409,
        ERROR_MESSAGES.QUOTE_STALE,
        { code: ERROR_CODES.QUOTE_STALE, quote: outcome.quote },
        { noCache: true },
      );

    await setIdempotency(
      key,
      { status: outcome.status },
      200,
      60,
      {
        reservationId: r.id,
        requestHash,
        method: 'POST',
        path: '/api/reservations/change-dates',
      },
      tx,
    );
    return respond(outcome.status);
  });
}
