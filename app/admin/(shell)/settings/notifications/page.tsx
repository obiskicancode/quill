import Link from 'next/link';
import { eq } from 'drizzle-orm';
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MessageSquare,
  Send,
} from 'lucide-react';

import { PageHeader } from '@/components/admin/PageHeader';
import { SettingsNav } from '@/components/admin/settings/SettingsNav';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { notificationTemplates, staffUsers } from '@/db/schema';
import { requireAdminPage } from '@/lib/auth/guards';
import { listTemplateRegistry } from '@/lib/notifications/registry';

export const metadata = {
  title: 'Notification Templates | Admin',
};

const GROUP_LABELS: Record<string, string> = {
  guest_booking: 'Guest Booking Emails',
  guest_payment: 'Guest Payment Emails',
  staff_alert: 'Staff Alerts',
  enquiry_reply: 'Enquiry Replies',
};

export default async function NotificationTemplatesPage() {
  await requireAdminPage('settings.hotel.manage');

  // Load custom templates from database joined with staff_users
  const customRows = await db
    .select({
      template: notificationTemplates,
      staff: {
        firstName: staffUsers.firstName,
        lastName: staffUsers.lastName,
      },
    })
    .from(notificationTemplates)
    .leftJoin(staffUsers, eq(notificationTemplates.updatedBy, staffUsers.id));

  const customMap = new Map<string, (typeof customRows)[number]>();
  for (const row of customRows) {
    customMap.set(`${row.template.key}_${row.template.channel}`, row);
  }

  const registry = listTemplateRegistry();

  interface TemplateCardItem {
    key: string;
    name: string;
    channel: string;
    isMandatory: boolean;
    isCustomized: boolean;
    isActive: boolean;
    updatedAt: string | null;
    updatedByName: string | null;
  }

  const grouped: Record<string, TemplateCardItem[]> = {
    guest_booking: [],
    guest_payment: [],
    staff_alert: [],
    enquiry_reply: [],
  };

  for (const item of registry) {
    const custom = customMap.get(`${item.key}_${item.channel}`);
    grouped[item.group]?.push({
      key: item.key,
      name: item.name,
      channel: item.channel,
      isMandatory: item.isMandatory,
      isCustomized: Boolean(custom),
      isActive: custom ? custom.template.isActive : true,
      updatedAt: custom?.template.updatedAt
        ? new Date(custom.template.updatedAt).toISOString()
        : null,
      updatedByName: custom?.staff?.firstName
        ? `${custom.staff.firstName} ${custom.staff.lastName}`
        : null,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Templates"
        description="Branded transactional emails, guest replies, payment instructions and staff booking alerts."
      />

      <SettingsNav />

      {/* Channel Connection Status Panel */}
      <Card className="rounded-card border-line bg-card p-5 shadow-xs">
        <h2 className="font-display text-sm font-semibold tracking-wider text-muted-foreground uppercase">
          Delivery Channels Status
        </h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-control border border-line bg-paper/60 p-3 text-small">
            <Mail className="size-5 text-primary" aria-hidden />
            <div>
              <div className="font-semibold">Email Channel</div>
              <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-primary">
                <CheckCircle2 className="size-3" /> Sending Active
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-control border border-line bg-paper/60 p-3 text-small">
            <MessageSquare className="size-5 text-amber-600" aria-hidden />
            <div>
              <div className="font-semibold">WhatsApp Channel</div>
              <div className="mt-0.5 text-xs font-medium text-amber-700">
                Not connected (wa.me link only)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-control border border-line bg-paper/60 p-3 text-small">
            <Send className="size-5 text-muted-foreground" aria-hidden />
            <div>
              <div className="font-semibold">SMS Channel</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Not connected
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Template Groups */}
      <div className="space-y-6">
        {Object.entries(grouped).map(([groupKey, templates]) => (
          <div key={groupKey} className="space-y-3">
            <h3 className="font-display text-base font-semibold">
              {GROUP_LABELS[groupKey]}
            </h3>

            <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card shadow-xs">
              {templates.map((tpl) => (
                <div
                  key={`${tpl.key}_${tpl.channel}`}
                  className="flex flex-col gap-2 p-4 transition-colors hover:bg-paper/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-small font-semibold">
                        {tpl.name}
                      </span>
                      <span className="rounded-full bg-ink/10 px-2 py-0.5 font-mono text-xs text-muted-foreground uppercase">
                        {tpl.channel}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          tpl.isCustomized
                            ? 'bg-primary/10 text-primary'
                            : 'bg-ink/5 text-muted-foreground'
                        }`}
                      >
                        {tpl.isCustomized ? 'Customised' : 'Default'}
                      </span>
                      {!tpl.isActive && (
                        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                          Disabled
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-mono">{tpl.key}</span>
                      {tpl.updatedAt && (
                        <>
                          <span>•</span>
                          <span>
                            Updated{' '}
                            {new Date(tpl.updatedAt).toLocaleDateString(
                              'en-GB',
                            )}{' '}
                            {tpl.updatedByName && `by ${tpl.updatedByName}`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/admin/settings/notifications/templates/${tpl.key}/${tpl.channel}`}
                    className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-control border border-line px-3.5 text-small font-semibold hover:bg-ink/5 sm:self-auto"
                  >
                    Edit Template
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
