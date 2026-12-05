/**
 * Transactional email helpers. Each function queues a notification row rather
 * than sending inline, so delivery is retried by the notification worker and a
 * logging failure never blocks the caller's request.
 */
import { config } from '@/config';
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
      subject: 'Reset your admin password',
      body: `A password reset was requested for ${staff.firstName}. Reset your password using this link:\n${resetUrl}\nThis link expires at ${expiresAt.toISOString()}.`,
      status: 'queued',
    });
    logger.info('notification.queued', {
      templateKey: 'admin_password_reset',
      staffId: staff.id,
    });
  } catch (error) {
    logger.error('Could not record password reset notification', {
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
      subject: `You have been invited to Quill Apartments Admin (${staff.role})`,
      body: `Hello ${staff.firstName},\n\n${invitedByName} has invited you to join the Quill Apartments management team as a ${staff.role}.\n\nPlease set your password and enrol in 2FA using this link:\n${inviteUrl}\n\nThis invitation link expires at ${expiresAt.toISOString()}.`,
      status: 'queued',
    });
    logger.info('notification.queued', {
      templateKey: 'staff_invitation',
      staffId: staff.id,
    });
  } catch (error) {
    logger.error('Could not record staff invitation notification', {
      email: staff.email,
      error: error,
    });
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
          subject: `Security Alert: ${action} on ${targetStaffName}`,
          body: `A sensitive security action was executed:\n\nAction: ${action}\nTarget: ${targetStaffName}\nPerformed by: ${actorName}\nIP Address: ${ipAddress || 'unknown'}\nTimestamp: ${timestamp}`,
          status: 'queued',
        },
        executor,
      );
      logger.info('notification.queued', { templateKey: 'security_alert' });
    } catch (error) {
      if (executor) throw error;
      logger.error('Could not queue security alert email', {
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
      subject: `Refund processed for booking ${reservationReference}`,
      body: `Dear ${guestName},\n\nA refund of ${formattedAmount} has been processed for your booking ${reservationReference} via ${method} (Reference: ${reference}).\n\n${note ? `Note: ${note}\n\n` : ''}Thank you for your patience.`,
      status: 'queued',
    });
    logger.info('notification.queued', {
      templateKey: 'refund_issued',
      reservationReference,
    });
  } catch (error) {
    logger.error('Could not queue refund issued email', {
      guestEmail,
      error: error,
    });
  }
}
