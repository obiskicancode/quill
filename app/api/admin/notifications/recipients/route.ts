import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  createNotificationRecipient,
  hasNotificationRecipientDestination,
  listNotificationRecipients,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { toRecipientDTO } from '@/lib/notifications/recipients';
import { RecipientInputSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const rows = await listNotificationRecipients();
  const dtos = rows.map(toRecipientDTO);

  return apiOk(dtos, { noCache: true });
}

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_PAYLOAD, undefined, {
      noCache: true,
    });
  }

  const parsed = RecipientInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiFail(
      400,
      parsed.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
      {
        errors: parsed.error.format(),
      },
      { noCache: true },
    );
  }

  const {
    channel,
    destination,
    label,
    receivesBookings,
    receivesEnquiries,
    isActive,
  } = parsed.data;

  // Enforce uniqueness per channel and destination
  const duplicate = await hasNotificationRecipientDestination(
    channel,
    destination,
  );

  if (duplicate) {
    return apiFail(
      400,
      ERROR_MESSAGES.NOTIFICATION_RECIPIENT_ALREADY_EXISTS(
        channel,
        destination,
      ),
      undefined,
      {
        noCache: true,
      },
    );
  }

  const templateKey =
    receivesBookings && receivesEnquiries
      ? 'booking,enquiry'
      : receivesBookings
        ? 'booking'
        : receivesEnquiries
          ? 'enquiry'
          : 'none';

  const recipientType = `${channel}:${label || ''}`;

  const created = await createNotificationRecipient({
    templateKey,
    recipientType,
    email: channel === 'email' ? destination : null,
    phone: channel !== 'email' ? destination : null,
    isActive,
  });

  return apiOk(toRecipientDTO(created), { noCache: true });
}
