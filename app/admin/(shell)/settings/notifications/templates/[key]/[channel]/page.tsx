import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';

import { TemplateEditorClient } from '@/components/admin/settings/TemplateEditorClient';
import { db } from '@/db';
import { notificationTemplates } from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';
import { getTemplateRegistryEntry } from '@/lib/notifications/registry';

export default async function TemplateEditorPage({
  params,
}: {
  params: Promise<{ key: string; channel: string }>;
}) {
  await requireAdminPage('settings.hotel.manage');

  const { key, channel } = await params;

  const reg = getTemplateRegistryEntry(key);
  if (!reg || reg.channel !== channel) {
    notFound();
  }

  const [custom] = await db
    .select()
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.key, key),
        eq(
          notificationTemplates.channel,
          channel as 'email' | 'whatsapp' | 'sms',
        ),
      ),
    )
    .limit(1);

  return (
    <TemplateEditorClient
      template={{
        key: reg.key,
        name: reg.name,
        channel: reg.channel,
        group: reg.group,
        isMandatory: reg.isMandatory,
        allowedPlaceholders: [...reg.allowedPlaceholders],
        requiredPlaceholders: [...reg.requiredPlaceholders],
        sampleVariables: reg.sampleVariables,
        defaultSubject: reg.defaultSubject,
        defaultBody: reg.defaultBody,
        currentSubject: custom?.subject ?? reg.defaultSubject,
        currentBody: custom?.body ?? reg.defaultBody,
        isActive: custom ? custom.isActive : true,
        isCustomized: Boolean(custom),
      }}
    />
  );
}
