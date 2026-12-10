import { guardAdminApi } from '@/lib/auth/guards';
import { apiOk } from '@/lib/http/envelope';
import { listTemplateRegistry } from '@/lib/notifications/registry';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;
  return apiOk(listTemplateRegistry(), { noCache: true });
}
