import { and, eq, ne } from 'drizzle-orm';

import { config } from '@/config';
import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { payments } from '@/db/schema';
import { CHECKOUT_ACTIONABLE_STATUSES } from '@/lib/booking/recovery';
import { getAccess } from '@/lib/booking/session';
import {
  attachChangePayment,
  commitPaymentInit,
  ensureBankTransferPayment,
  insertPayment,
  saveStoredReservation,
  type PaymentInitOutcome,
  type PaymentInitStep,
} from '@/lib/booking/store';
import { loadReservation } from '@/lib/booking/view';
import { getCheckoutSettings } from '@/lib/checkout/settings';
import { createReference } from '@/lib/db/reference';
import { getIdempotencyRecord } from '@/lib/db/repositories/idempotency.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp } from '@/lib/http/request';
import { logger } from '@/lib/logger';
import { requireManage } from '@/lib/manage/auth';
import { queueGuestPaymentNotice } from '@/lib/notifications/guest-events';
import {
  tryGetPaymentProvider,
  type PaymentProviderAdapter,
} from '@/lib/payments';
import { rateLimit } from '@/lib/rate-limit';
import { installmentDue } from '@/lib/reservations/ledger';
import { fieldErrorsFrom, paymentInitSchema } from '@/schemas/checkout.schema';
import type { ApiError, PaymentInitResponse } from '@/types/checkout.types';

const fail = (status: number, error: ApiError) =>
  apiFail(status, error.message, error);

function paymentInitFailed(input: {
  reservationId: string;
  changeId?: string | null;
  message: string;
}) {
  logger.warn('payment.init_failed', {
    reservationId: input.reservationId,
    changeId: input.changeId ?? null,
    reason: input.message,
  });
  return fail(409, {
    code: ERROR_CODES.PAYMENT_INIT_FAILED,
    message: input.message,
  });
}

function appUrl(path: string): string {
  return `${config.SITE.URL.replace(/\/$/, '')}${path}`;
}

type Plan =
  | { kind: 'bank_transfer' }
  | {
      kind: 'online';
      providerId: PaymentProviderAdapter['id'];
      url: string;
      providerReference: string;
      amountMinor: number;
    };

function rejectInit(status: number, message: string): PaymentInitStep {
  return {
    reject: { status, error: { code: ERROR_CODES.VALIDATION, message } },
  };
}

function initResponse(outcome: PaymentInitOutcome) {
  if (outcome.kind === 'ok' || outcome.kind === 'replay')
    return apiOk(outcome.response);
  if (outcome.kind === 'in_progress')
    return fail(409, {
      code: ERROR_CODES.VALIDATION,
      message: ERROR_MESSAGES.REQUEST_IN_PROGRESS,
    });
  return fail(outcome.status, outcome.error);
}

/**
 * Opens the hosted session for an online attempt before anything is written, because
 * no transaction may span the provider call. Every attempt gets a fresh provider
 * reference: the provider rejects a reference it has already seen, and an old session
 * must never be forced onto a new attempt. Replaying a completed attempt is handled by
 * the idempotency record instead.
 */
async function openProviderSession(input: {
  provider: PaymentProviderAdapter;
  reference: string;
  email: string;
  amountMinor: number;
  callbackUrl: string;
  changeId?: string | null;
}): Promise<{
  url: string;
  providerReference: string;
}> {
  const providerReference = createReference();
  const { redirectUrl } = await input.provider.initialize({
    email: input.email,
    amountMinor: input.amountMinor,
    currency: 'NGN',
    reference: providerReference,
    callbackUrl: input.callbackUrl,
    metadata: {
      reservationReference: input.reference,
      ...(input.changeId ? { changeId: input.changeId } : {}),
    },
  });
  return { url: redirectUrl, providerReference };
}

/**
 * Starts a payment: returns the hotel's bank details, or a hosted redirect from the configured online provider.
 * Each attempt opens a new provider session, and every write the attempt needs — payment row, reservation,
 * replayable reply — lands in a single commit.
 */
export async function POST(req: Request) {
  const client = clientIp(req) ?? 'local';
  if (!(await rateLimit(`pay-init:${client}`, 20, 60_000)).allowed) {
    return fail(429, {
      code: ERROR_CODES.RATE_LIMITED,
      message: ERROR_MESSAGES.RATE_LIMITED,
    });
  }

  const parsed = paymentInitSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success)
    return fail(422, {
      code: ERROR_CODES.VALIDATION,
      message: ERROR_MESSAGES.INVALID_PAYMENT_REQUEST,
      fieldErrors: fieldErrorsFrom(parsed.error),
    });
  const { reference, method, idempotencyKey, purpose, changeId } = parsed.data;

  const idKey = `pay:${reference}:${purpose ?? 'booking'}:${changeId ?? 'none'}:${idempotencyKey}`;
  const previous = await getIdempotencyRecord(idKey);
  if (previous?.response)
    return apiOk(previous.response as PaymentInitResponse);

  const settings = await getCheckoutSettings();
  const r = await loadReservation(reference);
  if (!r)
    return fail(404, {
      code: ERROR_CODES.NOT_FOUND,
      message: ERROR_MESSAGES.RESERVATION_NOT_FOUND,
    });
  if (r.status === 'expired')
    return fail(410, {
      code: ERROR_CODES.HOLD_EXPIRED,
      message: ERROR_MESSAGES.HOLD_EXPIRED,
    });
  if (r.status === 'cancelled')
    return fail(409, {
      code: ERROR_CODES.VALIDATION,
      message: ERROR_MESSAGES.RESERVATION_CANCELLED,
    });

  if (purpose !== 'change') {
    const access = await getAccess(reference);
    if (!access)
      return fail(401, {
        code: ERROR_CODES.UNAUTHORIZED,
        message: ERROR_MESSAGES.SESSION_EXPIRED,
      });
  } else {
    const auth = await requireManage(req, reference);
    if (!auth.ok) return auth.res;
  }

  // These reads answer the common cases before any work starts. The transaction
  // repeats them against the locked row, and that is the one that decides.
  const pending = purpose === 'change' ? r.pendingChange : null;
  if (purpose === 'change') {
    if (!pending || pending.changeId !== changeId)
      return fail(409, {
        code: ERROR_CODES.VALIDATION,
        message: ERROR_MESSAGES.NO_PENDING_DATE_CHANGE,
      });
    if (pending.status === 'awaiting_verification')
      return fail(409, {
        code: ERROR_CODES.VALIDATION,
        message: ERROR_MESSAGES.CHANGE_AWAITING_VERIFICATION,
      });
  } else {
    if (r.mode === 'pay_at_hotel' || installmentDue(r) === 0)
      return fail(400, {
        code: ERROR_CODES.VALIDATION,
        message: ERROR_MESSAGES.NOTHING_TO_PAY_ONLINE,
      });
    if (!CHECKOUT_ACTIONABLE_STATUSES.includes(r.status))
      return fail(409, {
        code: ERROR_CODES.VALIDATION,
        message: ERROR_MESSAGES.RESERVATION_ALREADY_PROCESSING,
      });
  }

  let plan: Plan;
  if (method === 'bank_transfer') {
    plan = { kind: 'bank_transfer' };
  } else {
    const provider = tryGetPaymentProvider();
    if (!provider?.isConfigured())
      return paymentInitFailed({
        reservationId: r.id,
        changeId: pending?.changeId,
        message: ERROR_MESSAGES.ONLINE_PAYMENTS_UNAVAILABLE,
      });
    if (!r.guest.email)
      return paymentInitFailed({
        reservationId: r.id,
        changeId: pending?.changeId,
        message: ERROR_MESSAGES.EMAIL_REQUIRED_FOR_ONLINE_PAYMENT,
      });

    const amountMinor = pending ? pending.amountDueMinor : installmentDue(r);
    try {
      const session = await openProviderSession({
        provider,
        reference,
        email: r.guest.email,
        amountMinor,
        callbackUrl: appUrl(
          purpose === 'change'
            ? `/booking/manage?ref=${encodeURIComponent(reference)}&return=change`
            : `/booking/confirmation?ref=${encodeURIComponent(reference)}&return=1`,
        ),
        changeId: pending?.changeId,
      });
      plan = {
        kind: 'online',
        providerId: provider.id,
        amountMinor,
        ...session,
      };
    } catch {
      return paymentInitFailed({
        reservationId: r.id,
        changeId: pending?.changeId,
        message: ERROR_MESSAGES.PAYMENT_PROVIDER_UNREACHABLE,
      });
    }
  }

  const outcome = await commitPaymentInit({
    idKey,
    reference,
    reservationId: r.id,
    apply: async ({ r: fresh, tx }) => {
      if (fresh.status === 'expired')
        return {
          reject: {
            status: 410,
            error: {
              code: ERROR_CODES.HOLD_EXPIRED,
              message: ERROR_MESSAGES.HOLD_EXPIRED,
            },
          },
        };
      if (fresh.status === 'cancelled')
        return rejectInit(409, ERROR_MESSAGES.RESERVATION_CANCELLED);

      const change = purpose === 'change' ? fresh.pendingChange : null;
      if (purpose === 'change') {
        if (!change || change.changeId !== changeId)
          return rejectInit(409, ERROR_MESSAGES.NO_PENDING_DATE_CHANGE);
        if (change.status === 'awaiting_verification')
          return rejectInit(409, ERROR_MESSAGES.CHANGE_AWAITING_VERIFICATION);
      } else {
        if (fresh.mode === 'pay_at_hotel' || installmentDue(fresh) === 0)
          return rejectInit(400, ERROR_MESSAGES.NOTHING_TO_PAY_ONLINE);
        if (!CHECKOUT_ACTIONABLE_STATUSES.includes(fresh.status))
          return rejectInit(409, ERROR_MESSAGES.RESERVATION_ALREADY_PROCESSING);
      }

      if (plan.kind === 'bank_transfer') {
        const alreadyAwaitingTransfer =
          (change?.status ?? fresh.status) === 'awaiting_transfer';
        if (change) {
          change.method = 'bank_transfer';
          change.status = 'awaiting_transfer';
        } else {
          fresh.status = 'awaiting_transfer';
          await ensureBankTransferPayment(
            { reservationId: fresh.id, amountMinor: installmentDue(fresh) },
            tx,
          );
        }
        await saveStoredReservation(fresh, tx);
        if (!alreadyAwaitingTransfer)
          await queueGuestPaymentNotice(tx, fresh, {
            kind: 'bank_transfer',
            bank: settings.bank,
            amountMinor: change?.amountDueMinor ?? installmentDue(fresh),
            dueAt: change?.holdExpiresAt ?? fresh.holdExpiresAt,
            changeId: change?.changeId,
          });
        return {
          response: {
            kind: 'bank_transfer',
            bank: settings.bank,
            amountMinor: change ? change.amountDueMinor : installmentDue(fresh),
            reference,
          },
        };
      }

      const expected = change ? change.amountDueMinor : installmentDue(fresh);
      if (plan.amountMinor !== expected)
        return rejectInit(409, ERROR_MESSAGES.PRICE_CHANGED);
      await tx
        .update(payments)
        .set({
          status: 'failed',
          failedAt: new Date(),
          providerResponse: {
            reason: 'superseded',
            source: 'checkout_hold_update',
          },
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(payments.reservationId, fresh.id),
            eq(payments.status, 'pending'),
            ne(payments.type, 'refund'),
          ),
        );
      // The row has to describe the session the guest was just sent to, so it keeps
      // the amount and reference that call used instead of a re-read of them. It is
      // always a new row: reusing an old provider reference is what the provider rejects.
      const paymentId = await insertPayment(
        {
          reservationId: fresh.id,
          reference: plan.providerReference,
          method: 'online',
          amountMinor: plan.amountMinor,
          provider: plan.providerId,
          providerReference: plan.providerReference,
          note: change?.changeId ?? null,
        },
        tx,
      );
      if (change) {
        change.method = 'online';
        change.status = 'awaiting_payment';
        await attachChangePayment(change.changeId, paymentId, tx);
        await saveStoredReservation(fresh, tx);
      }
      await queueGuestPaymentNotice(tx, fresh, {
        kind: 'online',
        url: plan.url,
        amountMinor: plan.amountMinor,
        dueAt: change?.holdExpiresAt ?? fresh.holdExpiresAt,
        paymentReference: plan.providerReference,
      });
      return { response: { kind: 'redirect', url: plan.url } };
    },
  });

  return initResponse(outcome);
}
