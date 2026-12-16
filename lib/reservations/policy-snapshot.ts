import { cancellationDeadline } from '@/lib/dates';
import { HOTEL_TIME_ZONE } from '@/lib/format';
import type { ReservationSnapshot } from '@/types/booking.types';
import type { ISODate } from '@/types/dates.types';
import type { ReservationPolicySnapshot } from '@/types/reservation.types';

/** Project the booking's saved terms, not the hotel's current refund settings. */
export function projectAdminPolicySnapshot(
  snapshot: Pick<ReservationSnapshot, 'policy' | 'times'> | null,
  checkIn: ISODate,
  legacySettings?: {
    checkInTime: string | null;
    checkOutTime: string | null;
  },
): ReservationPolicySnapshot {
  const policy = snapshot?.policy;
  const terms = policy?.cancellation;
  const timeZone = snapshot?.times?.timeZone ?? HOTEL_TIME_ZONE;
  const state = !terms
    ? 'not_recorded'
    : terms.nonRefundable
      ? 'non_refundable'
      : terms.freeCancellationUntil
        ? 'free_window'
        : 'no_free_window';
  let cutoff: string | null = null;
  if (state === 'free_window') {
    cutoff = terms?.freeCancellationUntil?.instant ?? null;
  } else if (
    state === 'no_free_window' &&
    snapshot?.times?.checkIn24 &&
    typeof policy?.freeCancellationHours === 'number'
  ) {
    // Checkout stores no free window when its cutoff has already passed.
    // Show that cutoff for context, without implying that free cancellation applied.
    cutoff = cancellationDeadline(
      checkIn,
      snapshot.times.checkIn24,
      policy.freeCancellationHours,
      timeZone,
    ).instant;
  }
  return {
    cancellationState: state,
    cancellationCutoff: cutoff,
    timeZone,
    checkInTime:
      snapshot?.times?.checkIn24 ?? legacySettings?.checkInTime ?? '14:00',
    checkOutTime:
      snapshot?.times?.checkOut24 ?? legacySettings?.checkOutTime ?? '12:00',
    houseRules: policy?.houseRules ?? [],
  };
}
