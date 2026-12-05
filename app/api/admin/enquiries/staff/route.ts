import { guardAdminApi } from '@/lib/auth/guards';
import { listActiveEnquiryStaff } from '@/lib/enquiries/enquiries-admin.repo';
import { apiOk } from '@/lib/http/envelope';
import type { StaffOption } from '@/types/enquiries-admin.types';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, { permission: 'enquiries.view' });
  if (!guard.ok) return guard.response;
  const rows = await listActiveEnquiryStaff();
  return apiOk<StaffOption[]>(
    rows.map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`.trim(),
      role: row.role,
    })),
    { noCache: true },
  );
}
