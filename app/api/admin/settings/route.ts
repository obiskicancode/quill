import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { getActivePaymentProviderId } from '@/lib/payments';
import {
  getAdminSettingsChecklist,
  getAdminSettingsSections,
} from '@/lib/settings/admin-overview';
import type { AdminSettingsOverviewResponse } from '@/types/settings-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const settings = await getHotelSettings();
  if (!settings) {
    return apiFail(
      404,
      ERROR_MESSAGES.HOTEL_SETTINGS_NOT_INITIALIZED,
      undefined,
      {
        noCache: true,
      },
    );
  }

  const responsePayload: AdminSettingsOverviewResponse = {
    settings: { ...settings, updatedAt: settings.updatedAt.toISOString() },
    checklist: await getAdminSettingsChecklist(settings),
    sections: getAdminSettingsSections(settings),
  };

  return apiOk(
    { ...responsePayload, paymentProvider: getActivePaymentProviderId() },
    { noCache: true },
  );
}
