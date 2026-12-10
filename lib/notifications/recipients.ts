import type { NotificationRecipient } from '@/db/types';
import type { RecipientDTO } from '@/types/settings-admin.types';

export function toRecipientDTO(row: NotificationRecipient): RecipientDTO {
  const parts = (row.recipientType || '').split(':');
  const channel = (
    row.email ? 'email' : parts[0] === 'sms' ? 'sms' : 'whatsapp'
  ) as 'email' | 'whatsapp' | 'sms';
  const label = parts.length > 1 ? parts.slice(1).join(':') : row.recipientType;
  const destination = row.email || row.phone || '';
  const receivesBookings =
    /booking|reservation|payment/.test(row.templateKey) ||
    row.templateKey === 'all';
  const receivesEnquiries =
    row.templateKey.includes('enquir') || row.templateKey === 'all';

  return {
    id: row.id,
    channel,
    destination,
    label: label || null,
    receivesBookings,
    receivesEnquiries,
    isActive: row.isActive,
  };
}
