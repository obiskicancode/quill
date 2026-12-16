import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { SUCCESS_MESSAGES } from '@/constants/success-messages';
import { db } from '@/db';
import {
  paymentProofs,
  payments,
  paymentWebhookEvents,
  refunds,
  reservations,
  reservationStatusHistory,
  roomTypes,
  staffUsers,
} from '@/db/schema';
import { completeOnlinePayment, failOnlinePayment } from '@/lib/booking/store';
import {
  addDays,
  formatWeekdayDay,
  hotelClock,
  nightsBetween,
} from '@/lib/dates';
import { recordAuditLog } from '@/lib/db/repositories/audit.repo';
import { formatMinor, HOTEL_TIME_ZONE } from '@/lib/format';
import { sendRefundIssuedEmail } from '@/lib/mail';
import { createPaymentProvider as getPaymentProvider } from '@/lib/payments/factory';
import { isPaymentProviderId } from '@/lib/payments/provider';
import {
  canReconcile,
  computePaymentSummary,
  unreconcilePayment as unreconcilePaymentHelper,
  validateManualRefundPayout,
} from '@/lib/payments/reconciliation';
import { applyStoredWebhookEvent } from '@/lib/payments/webhook';
import {
  insertRefundPayment,
  recomputeReservationFinancials,
} from '@/lib/reservations/payment-ledger';
import type { AdminRole } from '@/types/auth.types';
import type {
  DailyPaymentStripItem,
  ManualRefundItem,
  ManualRefundPayoutInput,
  PaymentBreakdownItem,
  PaymentDetailResponse,
  PaymentListItem,
  PaymentsBreakdownResponse,
  PaymentsQueryParams,
  PaymentSummaryResponse,
  ReconcileResult,
  WebhookEventItem,
  WebhookEventsQueryParams,
} from '@/types/payments.types';

/**
 * Admin payments data access: summaries, breakdowns, listing and detail views,
 * reconciliation, manual refund payouts, and webhook event handling. Money
 * values are integer minor units; state-changing flows validate provider
 * status and payment state before updating.
 */

const recorder = alias(staffUsers, 'payment_recorder');

function resolveMethod(
  channel: string | null,
  provider: string,
): 'card' | 'ussd' | 'bank_transfer' | 'cash' {
  if (
    channel === 'cash' ||
    channel === 'bank_transfer' ||
    channel === 'card' ||
    channel === 'ussd'
  ) {
    return channel;
  }
  if (provider === 'cash') return 'cash';
  if (provider === 'bank_transfer') return 'bank_transfer';
  return 'card';
}

function resolveRefundMethod(
  channel: string | null,
  provider: string,
): 'card' | 'bank_transfer' | 'cash' {
  if (channel === 'cash' || channel === 'bank_transfer' || channel === 'card') {
    return channel;
  }
  if (provider === 'cash') return 'cash';
  if (provider === 'bank_transfer') return 'bank_transfer';
  return 'card';
}

/**
 * Summarizes payments in a date range and compares them with the immediately
 * preceding range of equal length, falling back to one day for the delta
 * window when the range is empty.
 */
export async function getPaymentsSummary(
  from: string,
  to: string,
): Promise<PaymentSummaryResponse> {
  const fromDate = new Date(from);
  const toDate = new Date(to);
  const durationMs = Math.max(toDate.getTime() - fromDate.getTime() + 1, 1);
  const prevFromDate = new Date(fromDate.getTime() - durationMs);
  const prevToDate = fromDate;

  const grouped = async (start: Date, end: Date, inclusive: boolean) => {
    const method = sql<string>`CASE WHEN channel IN ('cash','bank_transfer','card','ussd') THEN channel WHEN provider IN ('cash','bank_transfer') THEN provider::text ELSE 'card' END`;
    // Settlement-based cash metrics, but failed/pending attempts are dated at creation.
    const reportTime = sql`case when ${payments.status} = 'paid' then ${payments.paidAt} else ${payments.createdAt} end`;
    const rows = await db
      .select({
        type: payments.type,
        status: payments.status,
        method,
        reconciled: payments.reconciled,
        amountMinor: sql<number>`coalesce(sum(${payments.amountMinor}),0)`,
        count: sql<number>`count(*)`,
      })
      .from(payments)
      .where(
        and(
          sql`${reportTime} >= ${start.toISOString()}::timestamptz`,
          inclusive
            ? sql`${reportTime} <= ${end.toISOString()}::timestamptz`
            : sql`${reportTime} < ${end.toISOString()}::timestamptz`,
        ),
      )
      .groupBy(payments.type, payments.status, method, payments.reconciled);
    return rows.map((p) => ({
      ...p,
      id: 'aggregate',
      amountMinor: Number(p.amountMinor),
      count: Number(p.count),
      method: p.method as 'cash' | 'bank_transfer' | 'card' | 'ussd',
      provider: 'cash' as const,
      createdAt: start,
    }));
  };
  const [currentPayments, previousPayments] = await Promise.all([
    grouped(fromDate, toDate, true),
    grouped(prevFromDate, prevToDate, false),
  ]);
  return computePaymentSummary({
    currentPayments,
    previousPayments,
    range: { from, to, label: 'Selected Range' },
  });
}

/**
 * Aggregates paid, non-refund payments by method, provider, and day for the
 * given range (defaults to the last 30 days), plus a 7-day daily strip.
 */
export async function getPaymentsBreakdown(
  from?: string,
  to?: string,
  timeZone = HOTEL_TIME_ZONE,
): Promise<PaymentsBreakdownResponse> {
  const fromDate = from
    ? new Date(from)
    : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate = to ? new Date(to) : new Date();

  const list = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.status, 'paid'),
        sql`${payments.paidAt} >= ${fromDate.toISOString()}::timestamptz`,
        sql`${payments.paidAt} <= ${toDate.toISOString()}::timestamptz`,
      ),
    );

  let totalCollectedMinor = 0;
  const methodMap: Record<string, { count: number; amountMinor: number }> = {
    card: { count: 0, amountMinor: 0 },
    bank_transfer: { count: 0, amountMinor: 0 },
    cash: { count: 0, amountMinor: 0 },
    ussd: { count: 0, amountMinor: 0 },
  };

  const providerMap: Record<string, { count: number; amountMinor: number }> = {
    pos: { count: 0, amountMinor: 0 },
    paystack: { count: 0, amountMinor: 0 },
    flutterwave: { count: 0, amountMinor: 0 },
    stripe: { count: 0, amountMinor: 0 },
    bank_transfer: { count: 0, amountMinor: 0 },
    cash: { count: 0, amountMinor: 0 },
  };

  const dayMap: Record<string, { collectedMinor: number; count: number }> = {};

  for (const p of list) {
    if (!p.paidAt) continue;
    const dateKey = hotelClock(p.paidAt, timeZone).today;
    const day = (dayMap[dateKey] ??= { collectedMinor: 0, count: 0 });
    day.collectedMinor += p.type === 'refund' ? -p.amountMinor : p.amountMinor;
    day.count += 1;
    if (p.type === 'refund') continue;

    totalCollectedMinor += p.amountMinor;
    const methodKey = resolveMethod(p.channel, p.provider);
    methodMap[methodKey].count += 1;
    methodMap[methodKey].amountMinor += p.amountMinor;
    const provider = (providerMap[p.provider] ??= { count: 0, amountMinor: 0 });
    provider.count += 1;
    provider.amountMinor += p.amountMinor;
  }
  const methodLabels: Record<string, string> = {
    card: 'Card (Online)',
    bank_transfer: 'Bank Transfer',
    cash: 'Cash at Hotel',
    ussd: 'USSD',
  };

  const byMethod: PaymentBreakdownItem[] = Object.entries(methodMap).map(
    ([key, val]) => ({
      key,
      label: methodLabels[key] || key.replace('_', ' '),
      count: val.count,
      amountMinor: val.amountMinor,
      percent:
        totalCollectedMinor > 0
          ? Math.round((val.amountMinor / totalCollectedMinor) * 100)
          : 0,
    }),
  );

  const providerLabels: Record<string, string> = {
    pos: 'POS',
    paystack: 'Paystack',
    flutterwave: 'Flutterwave',
    stripe: 'Stripe',
    bank_transfer: 'Bank Transfer',
    cash: 'Cash at Hotel',
  };

  const byProvider: PaymentBreakdownItem[] = Object.entries(providerMap).map(
    ([key, val]) => ({
      key,
      label: providerLabels[key] || key,
      count: val.count,
      amountMinor: val.amountMinor,
      percent:
        totalCollectedMinor > 0
          ? Math.round((val.amountMinor / totalCollectedMinor) * 100)
          : 0,
    }),
  );

  const dailyStrip: DailyPaymentStripItem[] = [];
  const firstDay = hotelClock(fromDate, timeZone).today;
  const lastDay = hotelClock(toDate, timeZone).today;
  const daysCount = Math.min(7, nightsBetween(firstDay, lastDay) + 1);
  for (let i = daysCount - 1; i >= 0; i--) {
    const dateKey = addDays(lastDay, -i);
    const label = formatWeekdayDay(dateKey);
    const stat = dayMap[dateKey] || { collectedMinor: 0, count: 0 };
    dailyStrip.push({
      date: dateKey,
      label,
      collectedMinor: stat.collectedMinor,
      count: stat.count,
    });
  }

  return { byMethod, byProvider, dailyStrip };
}

export async function listPayments(params: PaymentsQueryParams): Promise<{
  items: PaymentListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const conditions = [];

  if (params.status && params.status !== 'all') {
    conditions.push(sql`${payments.status}::text = ${params.status}`);
  }
  if (params.type && params.type !== 'all') {
    conditions.push(sql`${payments.type}::text = ${params.type}`);
  }
  if (params.provider && params.provider !== 'all') {
    conditions.push(sql`${payments.provider}::text = ${params.provider}`);
  }
  if (params.method && params.method !== 'all') {
    conditions.push(eq(payments.channel, params.method));
  }
  if (params.reconciled === 'yes' || params.reconciled === 'no')
    conditions.push(eq(payments.status, 'paid'));
  if (params.reconciled === 'yes') {
    conditions.push(eq(payments.reconciled, true));
  } else if (params.reconciled === 'no') {
    conditions.push(eq(payments.reconciled, false));
  }

  // Review periods follow the same settlement date as the summary.
  const col =
    params.dateField === 'paid' ||
    params.reconciled === 'no' ||
    params.reconciled === 'yes'
      ? payments.paidAt
      : payments.createdAt;
  if (params.from) {
    conditions.push(
      params.from.length > 10
        ? sql`${col} >= ${params.from}::timestamptz`
        : sql`${col} >= (${params.from}::date::timestamp at time zone coalesce((select timezone from hotel_settings limit 1),'Africa/Lagos'))`,
    );
  }
  if (params.to) {
    conditions.push(
      params.to.length > 10
        ? sql`${col} <= ${params.to}::timestamptz`
        : sql`${col} < ((${params.to}::date+1)::timestamp at time zone coalesce((select timezone from hotel_settings limit 1),'Africa/Lagos'))`,
    );
  }

  if (params.minAmount) {
    conditions.push(sql`${payments.amountMinor} >= ${params.minAmount * 100}`);
  }
  if (params.maxAmount) {
    conditions.push(sql`${payments.amountMinor} <= ${params.maxAmount * 100}`);
  }

  if (params.q) {
    conditions.push(
      or(
        ilike(payments.reference, `%${params.q}%`),
        ilike(payments.providerRef, `%${params.q}%`),
      ),
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const countRes = await db
    .select({ count: sql<number>`count(*)` })
    .from(payments)
    .where(whereClause);

  const total = Number(countRes[0]?.count || 0);

  if (total === 0) {
    return {
      items: [],
      total: 0,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: 0,
    };
  }

  const offset = (params.page - 1) * params.pageSize;
  const rows = await db
    .select({
      payment: payments,
      recorder,
      hasProof: sql<boolean>`exists (select 1 from ${paymentProofs} where ${paymentProofs.paymentId} = ${payments.id})`,
      reservation: reservations,
      reconciledUser: staffUsers,
    })
    .from(payments)
    .leftJoin(reservations, eq(payments.reservationId, reservations.id))
    .leftJoin(staffUsers, eq(payments.reconciledBy, staffUsers.id))
    .leftJoin(recorder, eq(payments.recordedBy, recorder.id))
    .where(whereClause)
    .orderBy(desc(payments.createdAt))
    .limit(params.pageSize)
    .offset(offset);

  const items: PaymentListItem[] = rows.map(
    ({
      payment: p,
      reservation: r,
      reconciledUser: u,
      recorder: author,
      hasProof,
    }) => ({
      id: p.id,
      reference: p.reference,
      reservationId: p.reservationId,
      reservationRef: r?.reference || 'N/A',
      guestName: r?.guestName || 'Guest',
      guestEmail: r?.guestEmail || '',
      type: p.type,
      provider: p.provider,
      method: resolveMethod(p.channel, p.provider),
      status: p.status,
      amountMinor: p.amountMinor,
      feeMinor: p.feeMinor || 0,
      netAmountMinor: p.netAmountMinor || p.amountMinor,
      currency: p.currency,
      providerRef: p.providerRef,
      reconciled: p.reconciled,
      reconciledAt: p.reconciledAt?.toISOString() || null,
      reconciledBy: p.reconciledBy,
      reconciledByName: u ? `${u.firstName} ${u.lastName}` : null,
      note: p.note,
      proofUrl: hasProof
        ? `/api/admin/reservations/${p.reservationId}/proof?paymentId=${p.id}`
        : null,
      failureReason: null,
      idempotencyKey: p.id,
      reconciliationNote: p.reconciliationNote,
      recordedBy: p.recordedBy,
      recordedByName: author ? `${author.firstName} ${author.lastName}` : null,
      paidAt: p.paidAt?.toISOString() || null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    }),
  );

  return {
    items,
    total,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
  };
}

/**
 * Loads a payment with its reservation, refunds and webhook events. Raw
 * provider payloads are exposed only to owners.
 */
export async function getPaymentDetail(
  id: string,
  isOwner = false,
): Promise<PaymentDetailResponse | null> {
  const [row] = await db
    .select({
      payment: payments,
      reservation: reservations,
      roomType: roomTypes,
      staff: staffUsers,
      recorder,
    })
    .from(payments)
    .leftJoin(reservations, eq(payments.reservationId, reservations.id))
    .leftJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
    .leftJoin(staffUsers, eq(payments.reconciledBy, staffUsers.id))
    .leftJoin(recorder, eq(payments.recordedBy, recorder.id))
    .where(eq(payments.id, id))
    .limit(1);

  if (!row) return null;
  const {
    payment: p,
    reservation: r,
    roomType,
    staff: u,
    recorder: author,
  } = row;
  if (!r) return null;

  const [proof] = await db
    .select()
    .from(paymentProofs)
    .where(eq(paymentProofs.paymentId, p.id))
    .orderBy(desc(paymentProofs.uploadedAt))
    .limit(1);

  const relatedWebhooks = await db
    .select()
    .from(paymentWebhookEvents)
    .where(
      sql`${paymentWebhookEvents.payload}->>'reference' = ${p.reference} OR ${paymentWebhookEvents.payload}->'data'->>'reference' = ${p.reference}`,
    )
    .orderBy(desc(paymentWebhookEvents.createdAt))
    .limit(10);

  return {
    id: p.id,
    reference: p.reference,
    reservationId: p.reservationId,
    reservationRef: r?.reference || 'N/A',
    guestName: r?.guestName || 'Guest',
    guestEmail: r?.guestEmail || '',
    type: p.type,
    provider: p.provider,
    method: resolveMethod(p.channel, p.provider),
    status: p.status,
    amountMinor: p.amountMinor,
    feeMinor: p.feeMinor || 0,
    netAmountMinor: p.netAmountMinor || p.amountMinor,
    currency: p.currency,
    providerRef: p.providerRef,
    reconciled: p.reconciled,
    reconciledAt: p.reconciledAt?.toISOString() || null,
    reconciledBy: p.reconciledBy,
    reconciledByName: u ? `${u.firstName} ${u.lastName}` : null,
    note: p.note,
    proofUrl: proof
      ? `/api/admin/reservations/${p.reservationId}/proof?paymentId=${p.id}`
      : null,
    proofMimeType: proof?.mimeType ?? null,
    failureReason: null,
    idempotencyKey: p.id,
    reconciliationNote: p.reconciliationNote,
    recordedBy: p.recordedBy,
    recordedByName: author ? `${author.firstName} ${author.lastName}` : null,
    paidAt: p.paidAt?.toISOString() || null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    reservation: {
      id: r.id,
      reference: r.reference,
      guestName: r.guestName,
      guestEmail: r.guestEmail ?? '',
      roomTypeName: roomType?.name ?? 'Unknown room type',
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      nights: r.nights,
      status: r.status,
      totalMinor: r.totalMinor,
      amountPaidMinor: r.amountPaidMinor,
      amountRefundedMinor: r.amountRefundedMinor,
    },
    webhooks: relatedWebhooks.map((wh) => ({
      id: wh.id,
      provider: wh.provider,
      eventId: wh.eventId,
      eventType: wh.eventType,
      receivedAt: wh.createdAt.toISOString(),
      processed: wh.processed,
      processedAt: wh.processedAt?.toISOString() || null,
    })),
    rawGatewayResponse: isOwner
      ? (p.providerResponse as Record<string, unknown>) || null
      : null,
  };
}

interface ReviewActor {
  actorId: string;
  actorRole: AdminRole;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Keep network calls outside the transaction. Lock eligible rows in a stable order before signing off. */
export async function reconcilePaymentsBulk(
  params: ReviewActor & {
    paymentIds: string[];
    note?: string;
  },
): Promise<ReconcileResult> {
  const ids = [...new Set(params.paymentIds.map((id) => id.toLowerCase()))];
  const rows = await db
    .select()
    .from(payments)
    .where(inArray(payments.id, ids));
  const eligible = new Map<string, (typeof rows)[number]>();
  let unverifiedCount = 0;
  for (const p of rows) {
    if (!canReconcile({ ...p, method: p.channel }, params.actorId)) continue;
    if (p.type !== 'refund' && isPaymentProviderId(p.provider)) {
      try {
        const provider = getPaymentProvider(p.provider);
        const result =
          provider.isConfigured() &&
          (await provider.verifyTransaction?.(p.providerRef ?? p.reference));
        if (
          !result ||
          result.status !== 'paid' ||
          result.amountMinor !== p.amountMinor ||
          result.currency !== p.currency
        ) {
          unverifiedCount++;
          continue;
        }
      } catch {
        unverifiedCount++;
        continue;
      }
    }
    eligible.set(p.id, p);
  }
  const reconciledCount =
    eligible.size === 0
      ? 0
      : await db.transaction(async (tx) => {
          const locked = await tx
            .select()
            .from(payments)
            .where(inArray(payments.id, [...eligible.keys()]))
            .orderBy(payments.id)
            .for('update');
          let count = 0;
          for (const p of locked) {
            const candidate = eligible.get(p.id);
            if (
              !candidate ||
              !canReconcile({ ...p, method: p.channel }, params.actorId) ||
              p.updatedAt.getTime() !== candidate.updatedAt.getTime() ||
              p.amountMinor !== candidate.amountMinor ||
              p.currency !== candidate.currency ||
              p.providerRef !== candidate.providerRef ||
              p.provider !== candidate.provider ||
              p.reference !== candidate.reference ||
              p.type !== candidate.type
            )
              continue;
            const now = new Date();
            await tx
              .update(payments)
              .set({
                reconciled: true,
                reconciledAt: now,
                reconciledBy: params.actorId,
                reconciliationNote: params.note || null,
                updatedAt: now,
              })
              .where(eq(payments.id, p.id));
            await recordAuditLog(
              {
                actorId: params.actorId,
                actorRole: params.actorRole,
                ipAddress: params.ipAddress,
                userAgent: params.userAgent,
                entity: 'payment',
                entityId: p.id,
                action: 'reconcile',
                reason: params.note || 'Matched against hotel records',
                changes: {
                  reconciled: true,
                  amountMinor: p.amountMinor,
                  currency: p.currency,
                  type: p.type,
                  recordedBy: p.recordedBy,
                },
              },
              tx,
            );
            count++;
          }
          return count;
        });
  return {
    reconciledCount,
    skippedCount: rows.length - reconciledCount,
    missingCount: ids.length - rows.length,
    unverifiedCount,
  };
}

/** Re-queries the provider for a payment's current status and applies changes. */
export async function recheckPayment(paymentId: string): Promise<{
  ok: boolean;
  error?: string;
  providerStatus: string;
  paymentStatus?: string;
}> {
  const [p] = await db
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .limit(1);
  if (!p)
    return {
      ok: false,
      error: ERROR_MESSAGES.PAYMENT_NOT_FOUND,
      providerStatus: 'not_found',
    };

  if (p.type === 'refund')
    return {
      ok: true,
      providerStatus:
        p.status === 'paid'
          ? 'completed'
          : p.status === 'failed'
            ? 'failed'
            : 'processing',
      paymentStatus: p.status,
    };

  if (!isPaymentProviderId(p.provider))
    return {
      ok: true,
      providerStatus: 'manual',
      paymentStatus: p.status,
    };

  const provider = getPaymentProvider(p.provider);
  if (!provider.isConfigured() || !provider.verifyTransaction)
    return {
      ok: true,
      providerStatus: 'unavailable',
      paymentStatus: p.status,
    };

  const verification = await provider.verifyTransaction(
    p.providerRef ?? p.reference,
  );
  if (!verification)
    return {
      ok: true,
      providerStatus: 'unavailable',
      paymentStatus: p.status,
    };

  if (verification.status === 'paid') {
    const result = await completeOnlinePayment({
      provider: p.provider,
      reference: p.reference,
      amountMinor: verification.amountMinor,
      currency: verification.currency,
      payload: {
        ...(verification.payload ?? {}),
        source: 'admin_recheck',
      },
    });
    if (!result.ok)
      return {
        ok: false,
        error: ERROR_MESSAGES.PAYMENT_NOT_APPLIED(p.reference),
        providerStatus: 'paid',
        paymentStatus: p.status,
      };
    return {
      ok: true,
      providerStatus: 'completed',
      paymentStatus: 'paid',
    };
  }

  if (verification.status === 'failed') {
    await failOnlinePayment({
      provider: p.provider,
      reference: p.reference,
      payload: verification.payload ?? {},
    });
    const [current] = await db
      .select({ status: payments.status })
      .from(payments)
      .where(eq(payments.id, p.id));
    return {
      ok: true,
      providerStatus: current?.status === 'paid' ? 'completed' : 'failed',
      paymentStatus: current?.status ?? p.status,
    };
  }

  return {
    ok: true,
    providerStatus: 'pending',
    paymentStatus: p.status,
  };
}

/** Reverts a reconciliation; owner-only and audit-logged. */
export async function unreconcilePayment(
  params: ReviewActor & {
    paymentId: string;
    reason: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (params.actorRole !== 'owner') {
    return {
      ok: false,
      error: ERROR_MESSAGES.OWNERS_ONLY_UNRECONCILE,
    };
  }

  return db.transaction(async (tx) => {
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, params.paymentId))
      .limit(1)
      .for('update');

    if (!p) {
      return { ok: false, error: ERROR_MESSAGES.PAYMENT_NOT_FOUND };
    }

    const helperRes = unreconcilePaymentHelper({
      payment: {
        id: p.id,
        type: p.type,
        status: p.status,
        method: resolveMethod(p.channel, p.provider),
        provider: p.provider,
        amountMinor: p.amountMinor,
        reconciled: p.reconciled,
        note: p.note,
        createdAt: p.createdAt,
      },
      actorRole: params.actorRole,
      reason: params.reason,
    });

    if (!helperRes.ok) return helperRes;

    await tx
      .update(payments)
      .set({
        reconciled: false,
        reconciledAt: null,
        reconciledBy: null,
        reconciliationNote: null,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, params.paymentId));

    await recordAuditLog(
      {
        actorId: params.actorId,
        actorRole: params.actorRole,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        entity: 'payment',
        entityId: p.id,
        action: 'unreconcile',
        reason: params.reason,
        changes: {
          reconciled: false,
          previousReviewer: p.reconciledBy,
          previousReview: p.reconciledAt,
          previousNote: p.reconciliationNote,
        },
      },
      tx,
    );
    return { ok: true };
  });
}

export async function listManualRefunds(): Promise<ManualRefundItem[]> {
  const rows = await db
    .select({
      payment: payments,
      reservation: reservations,
    })
    .from(payments)
    .leftJoin(reservations, eq(payments.reservationId, reservations.id))
    .where(and(eq(payments.type, 'refund'), eq(payments.status, 'pending')));

  return rows.map(({ payment: p, reservation: r }) => ({
    id: p.id,
    reference: p.reference,
    reservationId: p.reservationId,
    reservationRef: r?.reference || 'N/A',
    guestName: r?.guestName || 'Guest',
    guestEmail: r?.guestEmail || '',
    amountMinor: p.amountMinor,
    refundDueMinor: p.amountMinor,
    provider: p.provider,
    method: resolveRefundMethod(p.channel, p.provider),
    status: p.status as 'pending' | 'paid' | 'failed',
    providerState: null,
    idempotencyKey: p.id,
    createdAt: p.createdAt.toISOString(),
  }));
}

/**
 * Records a manual refund payout, updates the refund ledger and notifies the
 * guest. Idempotent when the refund was already paid out.
 */
export async function markManualRefundPaidOut(params: {
  paymentId: string;
  input: ManualRefundPayoutInput;
  staffUserId: string;
  actorRole: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ ok: boolean; error?: string; already?: boolean }> {
  const result = await db.transaction(async (tx) => {
    const [candidate] = await tx
      .select({ reservationId: payments.reservationId })
      .from(payments)
      .where(eq(payments.id, params.paymentId))
      .limit(1);
    if (candidate)
      await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.id, candidate.reservationId))
        .for('update');
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, params.paymentId))
      .for('update')
      .limit(1);

    if (!p) {
      return {
        ok: false as const,
        error: ERROR_MESSAGES.REFUND_PAYMENT_NOT_FOUND,
      };
    }
    if (p.type !== 'refund') {
      return {
        ok: false as const,
        error: ERROR_MESSAGES.REFUND_PAYMENT_NOT_FOUND,
      };
    }
    if (p.status === 'paid') {
      if (
        p.providerRef === params.input.reference &&
        p.amountMinor === params.input.amountMinor &&
        p.channel === params.input.method
      )
        return { ok: true as const, already: true };
      return {
        ok: false as const,
        error: ERROR_MESSAGES.REFUND_ALREADY_PROCESSED,
      };
    }
    if (p.status !== 'pending')
      return {
        ok: false as const,
        error: ERROR_MESSAGES.REFUND_ALREADY_PROCESSED,
      };

    if (p.refundOfPaymentId && isPaymentProviderId(p.provider))
      return {
        ok: false as const,
        error: ERROR_MESSAGES.REFUND_PROVIDER_IN_PROGRESS,
      };

    const [r] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, p.reservationId))
      .for('update')
      .limit(1);

    if (!r) {
      return {
        ok: false as const,
        error: ERROR_MESSAGES.ASSOCIATED_RESERVATION_NOT_FOUND,
      };
    }

    const validation = validateManualRefundPayout({
      refundDueMinor: p.amountMinor,
      payoutAmountMinor: params.input.amountMinor,
      reservationTotalPaidMinor: r.amountPaidMinor,
      reservationTotalRefundedMinor: r.amountRefundedMinor,
    });

    if (!validation.ok) return validation;

    await tx
      .update(payments)
      .set({
        status: 'paid',
        amountMinor: params.input.amountMinor,
        paidAt: new Date(params.input.paidDate),
        channel: params.input.method,
        providerRef: params.input.reference,
        recordedBy: params.staffUserId,
        note: params.input.note,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, params.paymentId));

    await tx
      .update(refunds)
      .set({
        status: 'processed',
        amountMinor: params.input.amountMinor,
        method: params.input.method,
        providerRef: params.input.reference,
        processedAt: new Date(params.input.paidDate),
      })
      .where(eq(refunds.paymentId, params.paymentId));

    const remainder = p.amountMinor - params.input.amountMinor;
    if (remainder > 0) {
      // Keep the completed payout at this ID for retries, and carry the
      // outstanding obligation under a new ID linked to the original charge.
      await insertRefundPayment(tx, {
        reservationId: p.reservationId,
        originalPaymentId: p.refundOfPaymentId,
        amountMinor: remainder,
        method: p.channel ?? resolveRefundMethod(null, p.provider),
        provider: p.provider,
        status: 'pending',
        reason: p.note ?? 'Remaining amount from partial manual refund payout',
      });
    }
    await recomputeReservationFinancials(tx, r.id, r.totalMinor);

    await tx.insert(reservationStatusHistory).values({
      reservationId: r.id,
      fromStatus: r.status,
      toStatus: r.status,
      reason: `Manual refund paid out: ${formatMinor(params.input.amountMinor)} via ${params.input.method}`,
      changedBy: params.staffUserId,
    });

    await recordAuditLog(
      {
        actorId: params.staffUserId,
        actorRole: params.actorRole as import('@/types/auth.types').AdminRole,
        entity: 'payment',
        entityId: p.id,
        action: 'manual_refund_paid_out',
        reason: 'Manual refund paid out via ' + params.input.method,
        changes: { amountMinor: p.amountMinor },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
      tx,
    );
    if (!params.input.doNotEmailGuest && r.guestEmail) {
      await sendRefundIssuedEmail(
        {
          reservationId: r.id,
          paymentId: p.id,
          reservationReference: r.reference,
          guestEmail: r.guestEmail,
          guestName: r.guestName,
          amountMinor: params.input.amountMinor,
          method: params.input.method,
          reference: params.input.reference,
          note: params.input.note,
        },
        tx,
      );
    }
    return { ok: true as const };
  });
  return result;
}

export async function listWebhookEvents(
  params: WebhookEventsQueryParams,
): Promise<{ items: WebhookEventItem[]; total: number }> {
  const conditions = [];

  if (params.provider && params.provider !== 'all') {
    conditions.push(
      sql`${paymentWebhookEvents.provider}::text = ${params.provider}`,
    );
  }
  if (params.processed === 'yes') {
    conditions.push(eq(paymentWebhookEvents.processed, true));
  } else if (params.processed === 'no') {
    conditions.push(eq(paymentWebhookEvents.processed, false));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(paymentWebhookEvents)
    .where(whereClause)
    .orderBy(desc(paymentWebhookEvents.createdAt))
    .limit(params.pageSize);

  const now = Date.now();
  const items: WebhookEventItem[] = rows.map((evt) => {
    const elapsedMs = now - evt.createdAt.getTime();
    return {
      id: evt.id,
      provider: evt.provider,
      eventId: evt.eventId,
      eventType: evt.eventType,
      receivedAt: evt.createdAt.toISOString(),
      processed: evt.processed,
      processedAt: evt.processedAt?.toISOString() || null,
      isOverdue: !evt.processed && elapsedMs > 10 * 60 * 1000,
      payloadMasked: safeWebhookPayload(evt.payload),
    };
  });

  return { items, total: items.length };
}

/** Re-applies a stored webhook event, logging the retry. */
export async function reprocessWebhookEvent(
  id: string,
  actorId: string,
): Promise<{ ok: boolean; message: string }> {
  const [evt] = await db
    .select()
    .from(paymentWebhookEvents)
    .where(eq(paymentWebhookEvents.id, id))
    .limit(1);

  if (!evt) {
    return { ok: false, message: ERROR_MESSAGES.WEBHOOK_EVENT_NOT_FOUND };
  }

  if (evt.processed) {
    return {
      ok: false,
      message: ERROR_MESSAGES.WEBHOOK_ALREADY_PROCESSED,
    };
  }

  try {
    if (isPaymentProviderId(evt.provider))
      await applyStoredWebhookEvent(
        evt.provider,
        evt.eventType ?? '',
        evt.payload as Record<string, unknown>,
      );
  } catch (error) {
    await db
      .update(paymentWebhookEvents)
      .set({
        processed: false,
        processedAt: null,
        error: error instanceof Error ? error.message : String(error),
      })
      .where(eq(paymentWebhookEvents.id, id));
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }

  await db
    .update(paymentWebhookEvents)
    .set({ processed: true, processedAt: new Date(), error: null })
    .where(eq(paymentWebhookEvents.id, id));

  await recordAuditLog({
    actorId,
    actorRole: 'manager',
    entity: 'payment_webhook_event',
    entityId: id,
    action: 'reprocess',
    reason: 'Manual reprocess triggered by staff',
  });

  return { ok: true, message: SUCCESS_MESSAGES.WEBHOOK_REPROCESSED };
}

/** Event listing is intentionally an allowlist, not a raw provider payload. */
function safeWebhookPayload(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object') return {};
  const value = payload as Record<string, unknown>;
  const data =
    value.data && typeof value.data === 'object'
      ? (value.data as Record<string, unknown>)
      : value;
  return {
    event: typeof value.event === 'string' ? value.event : null,
    data: Object.fromEntries(
      [
        'id',
        'reference',
        'refund_reference',
        'transaction_reference',
        'amount',
        'currency',
        'status',
      ].flatMap((key) => {
        const item = data[key];
        return typeof item === 'string' || typeof item === 'number'
          ? [[key, item]]
          : [];
      }),
    ),
  };
}
