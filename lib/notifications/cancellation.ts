import { formatMinorExact } from '@/lib/format';

export function cancellationNoticeVariables(input: {
  guestName: string;
  reference: string;
  cancelledAt: Date;
  refundMinor: number;
  hotel?: { name?: string; phoneDisplay?: string } | null;
}) {
  return {
    guest_name: input.guestName,
    reference: input.reference,
    cancellation_date: input.cancelledAt.toISOString(),
    refund_amount: formatMinorExact(input.refundMinor),
    refund_timeline:
      input.refundMinor > 0
        ? 'Contact the hotel for the status of this refund.'
        : 'No refund was scheduled for this cancellation.',
    hotel_name: input.hotel?.name ?? '',
    hotel_phone: input.hotel?.phoneDisplay ?? '',
  };
}
