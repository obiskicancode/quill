import { guardAdminApi } from '@/lib/auth/guards';
import { apiOk } from '@/lib/http/envelope';
import { getAdminDeliveryLog } from '@/lib/notifications/admin-delivery-log';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const params = new URL(request.url).searchParams;
  return apiOk(
    await getAdminDeliveryLog((key) => params.get(key) ?? undefined),
    {
      noCache: true,
    },
  );
}
