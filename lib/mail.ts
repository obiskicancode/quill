/**
 * Transactional email helpers. Each function queues a notification row rather
 * than sending inline, so delivery is retried by the notification worker and a
 * logging failure never blocks the caller's request.
 */

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import type { db } from '@/db';
import type { StaffUser } from '@/db/types';
import { createNotificationLog } from '@/lib/db/repositories/notifications.repo';
import { formatMinorExact } from '@/lib/format';
import { logger } from '@/lib/logger';

/** Inputs for an admin password-reset email. */
interface PasswordResetEmail {
  staff: StaffUser;
  token: string;
  expiresAt: Date;
}

/** Queues a password-reset email for an admin account. */
export async function sendAdminPasswordResetEmail({
  staff,
  token,
  expiresAt,
}: PasswordResetEmail): Promise<void> {
  const resetUrl = `${config.SITE.URL.replace(/\/$/, '')}/admin/reset-password/${token}`;

  try {
    await createNotificationLog({
      templateKey: 'admin_password_reset',
      channel: 'email',
      recipient: staff.email,
      variables: {
        first_name: staff.firstName,
        reset_url: resetUrl,
        expires_at: expiresAt.toISOString(),
      },
      status: 'queued',
    });
    logger.info('notification.queued', {
      templateKey: 'admin_password_reset',
      staffId: staff.id,
    });
  } catch (error) {
    logger.error(ERROR_MESSAGES.COULD_NOT_RECORD_PASSWORD_RESET_NOTIFICATION, {
      staffId: staff.id,
      error: error,
    });
  }
}

/** Inputs for a staff invitation email. */
export interface StaffInvitationEmail {
  staff: Pick<StaffUser, 'id' | 'email' | 'firstName' | 'role'>;
  token: string;
  expiresAt: Date;
  invitedByName: string;
  invitedByEmail?: string;
}

/** Queues an invitation email with the password and 2FA setup link. */
export async function sendStaffInvitationEmail({
  staff,
  token,
  expiresAt,
  invitedByName,
}: StaffInvitationEmail): Promise<void> {
  const inviteUrl = `${config.SITE.URL.replace(/\/$/, '')}/admin/reset-password/${token}?invite=1`;

  try {
    await createNotificationLog({
      templateKey: 'staff_invitation',
      channel: 'email',
      recipient: staff.email,
      variables: {
        first_name: staff.firstName,
        role: staff.role,
        invited_by: invitedByName,
        invite_url: inviteUrl,
        expires_at: expiresAt.toISOString(),
      },
      status: 'queued',
    });
    logger.info('notification.queued', {
      templateKey: 'staff_invitation',
      staffId: staff.id,
    });
  } catch (error) {
    logger.error(
      ERROR_MESSAGES.COULD_NOT_RECORD_STAFF_INVITATION_NOTIFICATION,
      {
        email: staff.email,
        error: error,
      },
    );
  }
}

/** Inputs for the owner-only alert raised by sensitive staff actions. */
export interface SecurityAlertEmail {
  toOwnerEmails: string[];
  action: string;
  targetStaffName: string;
  actorName: string;
  ipAddress?: string | null;
}

/** Queues a security alert to every owner for a sensitive staff action. */
export async function sendSecurityAlertEmail(
  {
    toOwnerEmails,
    action,
    targetStaffName,
    actorName,
    ipAddress,
  }: SecurityAlertEmail,
  executor?: Pick<typeof db, 'insert'>,
): Promise<void> {
  const timestamp = new Date().toISOString();

  for (const recipient of toOwnerEmails) {
    try {
      await createNotificationLog(
        {
          templateKey: 'security_alert',
          channel: 'email',
          recipient,
          variables: {
            action,
            target_staff_name: targetStaffName,
            actor_name: actorName,
            ip_address: ipAddress || 'unknown',
            timestamp,
          },
          status: 'queued',
        },
        executor,
      );
      logger.info('notification.queued', { templateKey: 'security_alert' });
    } catch (error) {
      if (executor) throw error;
      logger.error(ERROR_MESSAGES.COULD_NOT_QUEUE_SECURITY_ALERT_EMAIL, {
        recipient,
        error: error,
      });
    }
  }
}

/** Inputs for the guest-facing refund confirmation email. */
export interface RefundIssuedEmail {
  reservationReference: string;
  guestEmail: string;
  guestName: string;
  amountMinor: number;
  method: string;
  reference: string;
  note?: string;
}

/** Queues a refund confirmation email to the guest. */
export async function sendRefundIssuedEmail({
  reservationReference,
  guestEmail,
  guestName,
  amountMinor,
  method,
  reference,
  note,
}: RefundIssuedEmail): Promise<void> {
  const formattedAmount = formatMinorExact(amountMinor);

  try {
    await createNotificationLog({
      templateKey: 'refund_issued',
      channel: 'email',
      recipient: guestEmail,
      variables: {
        guest_name: guestName,
        reference: reservationReference,
        refund_amount: formattedAmount,
        refund_method: method,
        refund_reference: reference,
        hotel_name: config.SITE.NAME,
        note: note ?? '',
      },
      status: 'queued',
    });
    logger.info('notification.queued', {
      templateKey: 'refund_issued',
      reservationReference,
    });
  } catch (error) {
    logger.error(ERROR_MESSAGES.COULD_NOT_QUEUE_REFUND_ISSUED_EMAIL, {
      guestEmail,
      error: error,
    });
  }
}
