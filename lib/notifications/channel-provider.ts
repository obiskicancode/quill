import { config } from '@/config';
import { createNotificationLog } from '@/lib/db/repositories/notifications.repo';
import { logger } from '@/lib/logger';
import type {
  NotificationChannelProvider,
  SendMessagePayload,
  SendResult,
} from '@/types/settings-admin.types';

export type {
  SendMessagePayload,
  SendResult,
  NotificationChannelProvider,
} from '@/types/settings-admin.types';

export class EmailChannelProvider implements NotificationChannelProvider {
  readonly channel = 'email' as const;

  isConnected(): boolean {
    return Boolean(config.NOTIFICATIONS.WEBHOOK_URL || config.isDev);
  }

  getStatusDescription(): string {
    if (config.NOTIFICATIONS.WEBHOOK_URL)
      return 'Connected (webhook delivery configured)';
    if (config.isDev) return 'Local console queue mode (development)';
    return 'Not configured (webhook URL missing)';
  }

  async send(payload: SendMessagePayload): Promise<SendResult> {
    try {
      const log = await createNotificationLog({
        templateKey: payload.templateKey,
        channel: 'email',
        recipient: payload.to,
        subject: payload.subject,
        body: payload.body,
        reservationId: payload.reservationId,
        dedupeKey: payload.dedupeKey,
        status: 'queued',
      });
      logger.info('notification.queued', {
        id: log.id,
        templateKey: payload.templateKey,
        channel: 'email',
      });
      return { ok: true, messageId: log.id, status: 'queued' };
    } catch (err) {
      logger.error('notification.queue_failed', {
        error: err,
        templateKey: payload.templateKey,
        channel: 'email',
      });
      return {
        ok: false,
        status: 'failed',
        error:
          err instanceof Error
            ? err.message
            : 'Failed to queue email notification',
      };
    }
  }
}

export class WhatsAppChannelProvider implements NotificationChannelProvider {
  readonly channel = 'whatsapp' as const;

  isConnected(): boolean {
    return false;
  }

  getStatusDescription(): string {
    return 'Not connected (staff send messages manually via wa.me link)';
  }

  async send(): Promise<SendResult> {
    return {
      ok: false,
      status: 'not_connected',
      error:
        'WhatsApp direct API provider is not connected. Use the manual wa.me link from the front desk.',
    };
  }
}

export class SmsChannelProvider implements NotificationChannelProvider {
  readonly channel = 'sms' as const;

  isConnected(): boolean {
    return false;
  }

  getStatusDescription(): string {
    return 'Not connected';
  }

  async send(): Promise<SendResult> {
    return {
      ok: false,
      status: 'not_connected',
      error: 'SMS gateway provider is not connected.',
    };
  }
}

export const emailProvider = new EmailChannelProvider();
export const whatsappProvider = new WhatsAppChannelProvider();
export const smsProvider = new SmsChannelProvider();

export function getChannelProvider(
  channel: 'email' | 'whatsapp' | 'sms',
): NotificationChannelProvider {
  switch (channel) {
    case 'email':
      return emailProvider;
    case 'whatsapp':
      return whatsappProvider;
    case 'sms':
      return smsProvider;
  }
}
