import { and, eq, isNotNull } from 'drizzle-orm';
import { z } from 'zod';

import { config } from '@/config';
import type { db } from '@/db';
import {
  hotelSettings,
  notificationLogs,
  notificationRecipients,
} from '@/db/schema';
import type { NewNotificationLog, NotificationRecipient } from '@/db/types';

import { toRecipientDTO } from './recipients';

type Executor = Pick<typeof db, 'select' | 'insert'>;

const emailSchema = z.email().max(255);

export function resolveStaffAlertEmails(
  rows: NotificationRecipient[],
  additionalEmail?: string | null,
): string[] {
  const destinations = rows.flatMap((row) => {
    const recipient = toRecipientDTO(row);
    if (
      !recipient.isActive ||
      recipient.channel !== 'email' ||
      !recipient.receivesEnquiries
    ) {
      return [];
    }
    return [recipient.destination];
  });
  if (additionalEmail) destinations.push(additionalEmail);

  const unique = new Map<string, string>();
  for (const destination of destinations) {
    const email = destination.trim();
    const normalized = email.toLowerCase();
    if (emailSchema.safeParse(email).success && !unique.has(normalized))
      unique.set(normalized, email);
  }
  return [...unique.values()];
}

async function queueEnquiryEmail(
  tx: Executor,
  variables: NonNullable<NewNotificationLog['variables']>,
  additionalEmail?: string | null,
): Promise<void> {
  const rows = await tx
    .select()
    .from(notificationRecipients)
    .where(
      and(
        eq(notificationRecipients.isActive, true),
        isNotNull(notificationRecipients.email),
      ),
    );
  const emails = resolveStaffAlertEmails(rows, additionalEmail);
  if (emails.length === 0) return;

  await tx.insert(notificationLogs).values(
    emails.map<NewNotificationLog>((recipient) => ({
      variables,
      templateKey: 'staff_new_enquiry',
      channel: 'email',
      recipient,
      status: 'queued',
    })),
  );
}

export async function queueStaffEnquiryAlert(
  tx: Executor,
  enquiry: {
    id: string;
    name: string;
    email: string;
    topic: string;
    message: string;
  },
  isContactForm: boolean,
) {
  const [contact] = isContactForm
    ? await tx
        .select({ email: hotelSettings.contactFormRecipient })
        .from(hotelSettings)
        .where(eq(hotelSettings.id, 1))
        .limit(1)
    : [];
  const base = config.SITE.URL.replace(/\/+$/, '');
  return queueEnquiryEmail(
    tx,
    {
      enquiry_id: enquiry.id,
      sender_name: enquiry.name,
      sender_email: enquiry.email,
      topic: enquiry.topic,
      message: enquiry.message,
      admin_url: `${base}/admin/enquiries/${encodeURIComponent(enquiry.id)}`,
    },
    contact?.email,
  );
}
