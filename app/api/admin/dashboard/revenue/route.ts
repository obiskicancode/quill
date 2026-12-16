import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { zonedClock } from '@/lib/dates';
import { getDashboardRevenue } from '@/lib/db/repositories/dashboard.repo';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { logger } from '@/lib/logger';
import { dashboardRevenueQuerySchema } from '@/schemas/dashboard.schema';
import type { DashboardRevenueResponse } from '@/types/dashboard.types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // Enforce revenue.view permission on server. Reception users will receive 403 Forbidden.
  const guard = await guardAdminApi(request, { permission: 'revenue.view' });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const parsed = dashboardRevenueQuerySchema.safeParse({
    range: url.searchParams.get('range') ?? '7d',
  });

  if (!parsed.success) {
    return apiFail(
      400,
      ERROR_MESSAGES.INVALID_REVENUE_RANGE,
      parsed.error.flatten(),
    );
  }

  const settings = await getHotelSettings();
  const timezone = settings?.timezone ?? 'Africa/Lagos';
  const clock = zonedClock(new Date(), timezone);

  try {
    const revenue = await getDashboardRevenue(
      parsed.data.range,
      clock.today,
      timezone,
    );
    const response: DashboardRevenueResponse = { revenue };
    return apiOk(response, { noCache: true });
  } catch (error) {
    logger.error(ERROR_MESSAGES.FAILED_TO_LOAD_DASHBOARD_REVENUE, {
      error: error,
    });
    return apiFail(500, ERROR_MESSAGES.FAILED_TO_LOAD_REVENUE);
  }
}
