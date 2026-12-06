import { randomUUID } from 'node:crypto';

import { payments } from '@/db/schema';
import type { Reservation } from '@/db/types';
import type { GuestInfo, ReservationSnapshot } from '@/types/booking.types';
import type {
  ConfirmationMode,
  ExtraSelection,
  GuestReservationStatus,
  PaymentMethod,
  PaymentProvider,
} from '@/types/checkout.types';
import type {
  HistoryEntry,
  HistoryType,
  PendingChange,
  RefundRecord,
  StoredCancellation,
} from '@/types/manage.types';

/** The full reservation shape used by guest views and manage mutations. */
export interface StoredReservation {
  version?: string;
  id: string;
  roomId: string;
  roomTypeId: string;
  reference: string;
  roomSlug: string;
  stay: {
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
    extraBed: boolean;
  };
  extras: ExtraSelection[];
  totals: {
    totalMinor: number;
    dueNowMinor: number;
    balanceAtHotelMinor: number;
  };
  mode: 'full' | 'deposit' | 'pay_at_hotel';
  confirmationMode: ConfirmationMode;
  method: PaymentMethod | null;
  status: GuestReservationStatus;
  holdExpiresAt: number;
  termsAcceptedAt: string;
  createdAt: number;
  proof: {
    type: string;
    size: number;
  } | null;
  guest: GuestInfo;
  snapshot: ReservationSnapshot;
  paidMinor: number;
  refundedMinor: number;
  pendingRefundMinor?: number;
  paymentReference: string | null;
  paymentProvider: PaymentProvider | 'bank_transfer' | 'cash' | null;
  paidAt: number | null;
  history: HistoryEntry[];
  changeCount: number;
  cancellation: StoredCancellation | null;
  refunds: RefundRecord[];
  pendingChange: PendingChange | null;
  notifications?: {
    kind: string;
    detail: string;
  }[];
}
export const newId = () => randomUUID();
export const paymentModeOf = (mode: string): StoredReservation['mode'] =>
  mode === 'full_online'
    ? 'full'
    : mode === 'deposit_online'
      ? 'deposit'
      : 'pay_at_hotel';
export const confirmationOf = (mode: string): ConfirmationMode =>
  mode === 'manual_approval' ? 'manual' : 'instant';
export function apiStatus(
  row: Reservation,
  payment: typeof payments.$inferSelect | null,
  proof: boolean,
): GuestReservationStatus {
  if (row.status === 'confirmed') return 'confirmed';
  if (row.status === 'checked_in') return 'checked_in';
  if (row.status === 'checked_out') return 'checked_out';
  if (row.status === 'cancelled') return 'cancelled';
  if (row.status === 'expired') return 'expired';
  if (row.status === 'no_show') return 'no_show';
  const confirmationManual = row.confirmationMode === 'manual_approval';
  if (row.paymentMode === 'pay_at_hotel')
    return confirmationManual ? 'pending_approval' : 'reserved_pay_at_hotel';
  if (!payment) return 'pending_payment';
  if (payment.status === 'failed') return 'payment_failed';
  if (payment.status === 'paid')
    return confirmationManual ? 'pending_approval' : 'pending_payment';
  if (payment.provider === 'bank_transfer')
    return proof ? 'awaiting_verification' : 'awaiting_transfer';
  return 'pending_payment';
}
export function historyType(status: Reservation['status']): HistoryType {
  switch (status) {
    case 'confirmed':
      return 'approved';
    case 'checked_in':
      return 'checked_in';
    case 'checked_out':
      return 'checked_out';
    case 'cancelled':
      return 'cancelled';
    case 'expired':
      return 'expired';
    case 'no_show':
      return 'no_show';
    default:
      return 'created';
  }
}
/** Appends a plain-language history entry to the in-memory reservation. */
export function logEvent(
  r: StoredReservation,
  type: HistoryType,
  detail?: string,
  actor: 'guest' | 'system' = 'system',
): void {
  void actor;
  r.history.push({ id: newId(), at: Date.now(), type, detail });
}
