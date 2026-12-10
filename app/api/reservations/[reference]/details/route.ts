import { createHash } from 'node:crypto';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { buildGuestReservation } from '@/lib/booking/view';
import { zonedClock } from '@/lib/dates';
import {
  getIdempotencyRecord,
  setIdempotency,
} from '@/lib/db/repositories/idempotency.repo';
import { apiOk } from '@/lib/http/envelope';
import { saveDetails } from '@/lib/manage/actions';
import {
  manageError,
  manageOpts,
  replayKey,
  requireManage,
} from '@/lib/manage/auth';
import { guestReservationCommand } from '@/lib/manage/command';
import { fieldErrorsFrom } from '@/schemas/checkout.schema';
import { detailsRequestSchema } from '@/schemas/manage.schema';

/** Updates name, phone, country, arrival time and special requests. The email cannot be changed here. */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ reference: string }> },
) {
  const { reference } = await ctx.params;
  const auth = await requireManage(req, reference);
  if (!auth.ok) return auth.res;

  const parsed = detailsRequestSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success)
    return manageError(422, {
      code: ERROR_CODES.VALIDATION,
      message: ERROR_MESSAGES.SOME_DETAILS_NEED_FIXING,
      fieldErrors: fieldErrorsFrom(parsed.error),
    });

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
    const done = async () =>
      apiOk(await buildGuestReservation(r, 'verified', { manage: opts }), {
        noCache: true,
      });

    const key = replayKey('det:' + reference, parsed.data.idempotencyKey);
    const previous = await getIdempotencyRecord(key, tx);
    if (previous && previous.requestHash !== requestHash)
      return manageError(409, {
        code: ERROR_CODES.NOT_ALLOWED,
        message:
          ERROR_MESSAGES.THIS_REQUEST_KEY_WAS_ALREADY_USED_FOR_DIFFERENT_DETAILS,
      });
    if (previous?.reservationId === r.id) return done();

    const outcome = await saveDetails(
      r,
      parsed.data.details,
      zonedClock(new Date(), r.snapshot.times.timeZone),
      tx,
    );
    if (outcome.status === 'not_allowed')
      return manageError(409, {
        code: ERROR_CODES.NOT_ALLOWED,
        message: outcome.reason,
      });
    await setIdempotency(
      key,
      { ok: true },
      200,
      60,
      {
        reservationId: r.id,
        requestHash,
        method: 'PATCH',
        path: '/api/reservations/details',
      },
      tx,
    );
    return done();
  });
}
