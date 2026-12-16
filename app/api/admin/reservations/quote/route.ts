import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { buildCheckoutQuote } from '@/lib/checkout/quote';
import { getCheckoutSettings } from '@/lib/checkout/settings';
import { getRoomTypeById } from '@/lib/db/repositories/rooms.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { staffQuote } from '@/lib/reservations/pricing';
import { reservationQuoteSchema } from '@/schemas/quote.schema';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const guard = await guardAdminApi(request, {
    permission: 'reservations.view',
  });
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = reservationQuoteSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      422,
      ERROR_MESSAGES.INVALID_QUOTE_PARAMETERS,
      parsed.error.flatten(),
    );
  }

  const {
    roomTypeId,
    checkIn,
    checkOut,
    adults,
    children,
    extraBed,
    extras,
    discount,
  } = parsed.data;

  const rt = await getRoomTypeById(roomTypeId);
  if (!rt) return apiFail(404, ERROR_MESSAGES.ROOM_TYPE_NOT_FOUND);

  try {
    const quote = await buildCheckoutQuote(
      {
        room: rt.slug,
        checkIn,
        checkOut,
        adults,
        children,
        extraBed,
        extras,
      },
      { staffPricing: true },
    );

    if (quote.status !== 'ok') {
      return apiOk(quote);
    }

    const modifiedQuote = staffQuote(
      quote,
      discount,
      discount ? (await getCheckoutSettings()).depositPercent : 0,
    );
    return apiOk(modifiedQuote, { noCache: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : ERROR_MESSAGES.FAILED_TO_CALCULATE_QUOTE_PERIOD;
    return apiFail(400, message);
  }
}
