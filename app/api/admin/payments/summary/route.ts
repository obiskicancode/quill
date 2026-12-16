import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { hotelClock } from '@/lib/dates';
import {
  getPaymentsBreakdown,
  getPaymentsSummary,
} from '@/lib/db/repositories/payments.repo';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { HOTEL_TIME_ZONE } from '@/lib/format';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { paymentReportPeriod } from '@/lib/payments/report-period';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, { permission: 'payments.view' });
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const settings = await getHotelSettings();
  const timeZone = settings?.timezone ?? HOTEL_TIME_ZONE;
  const now = new Date();
  const period = paymentReportPeriod(
    'this_month',
    hotelClock(now, timeZone).today,
    timeZone,
  );
  const to = searchParams.get('to') || now.toISOString();
  const from = searchParams.get('from') || period.from.toISOString();
  if (
    !Number.isFinite(Date.parse(from)) ||
    !Number.isFinite(Date.parse(to)) ||
    Date.parse(from) > Date.parse(to)
  )
    return apiFail(400, ERROR_MESSAGES.INVALID_REVENUE_RANGE);

  const [summary, breakdown] = await Promise.all([
    getPaymentsSummary(from, to),
    getPaymentsBreakdown(from, to, timeZone),
  ]);

  return apiOk({ summary, breakdown }, { noCache: true });
}
