import type { HotelSettings } from '@/db/types';
import { cancellationDeadline } from '@/lib/dates';
import { formatGuestTime } from '@/lib/format';
import { AfterDeadlineRuleSchema } from '@/schemas/settings-admin.schema';
import type { ReservationSnapshot } from '@/types/booking.types';
import type { CheckoutBreakdown, PolicySummary } from '@/types/checkout.types';

/** Seed snapshots obey the same persisted contract as real checkout, without global DB reads. */
export function seedReservationSnapshot(input: {
  hotel: HotelSettings;
  room: { name: string; slug: string; bedConfig: string; image: string | null };
  checkIn: string;
  breakdown: CheckoutBreakdown;
}): ReservationSnapshot {
  const { hotel, room, checkIn, breakdown } = input;
  const nonRefundable = hotel.cancellationPolicyType === 'non_refundable';
  const cancellation: PolicySummary = {
    nonRefundable,
    freeCancellationUntil:
      !nonRefundable && hotel.freeCancellationHours !== null
        ? cancellationDeadline(
            checkIn,
            hotel.checkInTime,
            hotel.freeCancellationHours,
            hotel.timezone,
          )
        : null,
    note: nonRefundable
      ? 'Non-refundable'
      : 'Cancellation follows the saved hotel policy.',
  };
  const phone = hotel.publicPhones[0] ?? '';
  return {
    room: {
      slug: room.slug,
      name: room.name,
      bedConfig: room.bedConfig,
      image: room.image ? { src: room.image, alt: room.name } : null,
    },
    breakdown,
    policy: {
      cancellation,
      checkInRules: `Check-in from ${formatGuestTime(hotel.checkInTime)}.`,
      checkOutRules: `Check-out by ${formatGuestTime(hotel.checkOutTime)}.`,
      houseRules: hotel.houseRules,
      idRequired: hotel.idRequiredAtCheckIn,
      idText: hotel.idRequirementText ?? '',
      afterDeadline: AfterDeadlineRuleSchema.parse(hotel.afterDeadlineRule),
      freeCancellationHours: hotel.freeCancellationHours,
    },
    hotel: {
      name: hotel.displayName,
      addressLines: [hotel.address, hotel.city, hotel.country].filter(
        (s): s is string => Boolean(s),
      ),
      mapQuery: hotel.address,
      phoneDisplay: phone,
      phoneTel: phone.replace(/[^+\d]/g, ''),
      whatsappNumber: hotel.whatsappNumber ?? '',
      reception: hotel.receptionHours ?? '',
      landmarks: [],
      howToFindUs: hotel.directionsText ?? '',
    },
    times: {
      checkIn: formatGuestTime(hotel.checkInTime),
      checkOut: formatGuestTime(hotel.checkOutTime),
      checkIn24: hotel.checkInTime.slice(0, 5),
      checkOut24: hotel.checkOutTime.slice(0, 5),
      timeZone: hotel.timezone,
    },
    providerName: 'Paystack',
    approvalResponse: 'Contact reception for approval status.',
    addExtras: { supported: false, catalog: [] },
  };
}
