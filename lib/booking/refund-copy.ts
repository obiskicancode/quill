import { formatMinorExact } from '@/lib/format';
import type { GuestCancellation } from '@/types/booking.types';

export function cancellationRefundCopy(c: GuestCancellation): string {
  const paid = formatMinorExact(c.refundProcessedMinor);
  const pending = formatMinorExact(c.refundPendingMinor);
  const timeline = c.timeline ? ` Expected within ${c.timeline}.` : '';
  switch (c.refundStatus) {
    case 'processed':
      return `${paid} has been refunded for this cancellation.`;
    case 'partially_processed':
      return `${paid} has been refunded. Another ${pending} is still pending.${timeline}`;
    case 'attention_required':
      return `${c.refundProcessedMinor > 0 ? `${paid} has been refunded. ` : ''}Part or all of your cancellation refund needs review. Please contact the hotel.`;
    case 'pending_manual':
      return `The hotel will refund ${pending} by bank transfer.${timeline} They may contact you for your account details.`;
    case 'initiated':
      return c.refundMethod === 'original_payment'
        ? `A refund of ${pending} to your original payment method has been started.${timeline}`
        : `A refund of ${pending} is pending.${timeline}`;
    case 'none':
      return 'No additional refund is due for this cancellation.';
    case 'unknown':
      return 'Contact the hotel to confirm whether a refund applies to this cancellation.';
  }
}
