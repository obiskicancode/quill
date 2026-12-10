import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  deleteNotificationRecipient,
  getNotificationRecipientById,
  hasOtherActiveBookingEmailRecipient,
  updateNotificationRecipient,
} from '@/lib/db/repositories/notifications.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { toRecipientDTO } from '@/lib/notifications/recipients';
import { RecipientInputSchema } from '@/schemas/settings-admin.schema';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const existing = await getNotificationRecipientById(id);

  if (!existing) {
    return apiFail(
      404,
      ERROR_MESSAGES.NOTIFICATION_RECIPIENT_NOT_FOUND,
      undefined,
      {
        noCache: true,
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_PAYLOAD, undefined, {
      noCache: true,
    });
  }

  const parsedBody =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? body
      : {};
  const parsed = RecipientInputSchema.safeParse({
    ...toRecipientDTO(existing),
    ...parsedBody,
  });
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

  const existingDto = toRecipientDTO(existing);
  const nextIsActive =
    parsed.data.isActive !== undefined
      ? parsed.data.isActive
      : existingDto.isActive;
  const nextReceivesBookings =
    parsed.data.receivesBookings !== undefined
      ? parsed.data.receivesBookings
      : existingDto.receivesBookings;
  const nextChannel =
    parsed.data.channel !== undefined
      ? parsed.data.channel
      : existingDto.channel;

  // Guard: At least one active email recipient for booking alerts must remain
  if (
    existingDto.isActive &&
    existingDto.channel === 'email' &&
    existingDto.receivesBookings &&
    (!nextIsActive || !nextReceivesBookings || nextChannel !== 'email')
  ) {
    if (!(await hasOtherActiveBookingEmailRecipient(id))) {
      return apiFail(
        400,
        ERROR_MESSAGES.CANNOT_DEACTIVATE_OR_CHANGE_THIS_RECIPIENT_QUILL_APARTMENTS_REQUIRES_AT_LEAST_ONE_ACTIVE_EMAIL_RECIPIENT_TO,
        undefined,
        { noCache: true },
      );
    }
  }

  const destination = parsed.data.destination || existingDto.destination;
  const channel = nextChannel;
  const label =
    parsed.data.label !== undefined ? parsed.data.label : existingDto.label;
  const receivesBookings = nextReceivesBookings;
  const receivesEnquiries =
    parsed.data.receivesEnquiries !== undefined
      ? parsed.data.receivesEnquiries
      : existingDto.receivesEnquiries;

  const templateKey =
    receivesBookings && receivesEnquiries
      ? 'booking,enquiry'
      : receivesBookings
        ? 'booking'
        : receivesEnquiries
          ? 'enquiry'
          : 'none';

  const recipientType = `${channel}:${label || ''}`;

  const updated = await updateNotificationRecipient(id, {
    templateKey,
    recipientType,
    email: channel === 'email' ? destination : null,
    phone: channel !== 'email' ? destination : null,
    isActive: nextIsActive,
  });
  if (!updated)
    return apiFail(
      404,
      ERROR_MESSAGES.NOTIFICATION_RECIPIENT_NOT_FOUND,
      undefined,
      {
        noCache: true,
      },
    );

  return apiOk(toRecipientDTO(updated), { noCache: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await params;
  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  const existing = await getNotificationRecipientById(id);

  if (!existing) {
    return apiFail(
      404,
      ERROR_MESSAGES.NOTIFICATION_RECIPIENT_NOT_FOUND,
      undefined,
      {
        noCache: true,
      },
    );
  }

  const existingDto = toRecipientDTO(existing);

  // Guard: At least one active email recipient for booking alerts must remain
  if (
    existingDto.isActive &&
    existingDto.channel === 'email' &&
    existingDto.receivesBookings
  ) {
    if (!(await hasOtherActiveBookingEmailRecipient(id))) {
      return apiFail(
        400,
        ERROR_MESSAGES.CANNOT_REMOVE_THIS_RECIPIENT_QUILL_APARTMENTS_REQUIRES_AT_LEAST_ONE_ACTIVE_EMAIL_RECIPIENT_TO_RECEIVE_NEW,
        undefined,
        { noCache: true },
      );
    }
  }

  await deleteNotificationRecipient(id);

  return apiOk({ success: true, id }, { noCache: true });
}
