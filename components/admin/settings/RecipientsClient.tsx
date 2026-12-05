'use client';

import { Mail, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { apiClient } from '@/app/api/axiosInstance';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import type { RecipientDTO } from '@/types/settings-admin.types';

interface RecipientsClientProps {
  initialRecipients: RecipientDTO[];
}

export function RecipientsClient({ initialRecipients }: RecipientsClientProps) {
  const confirm = useConfirm();
  const [recipients, setRecipients] =
    useState<RecipientDTO[]>(initialRecipients);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<RecipientDTO> | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiClient(
        '/api/admin/notifications/recipients'.replace(/^\/api(?=\/)/, ''),
        {},
      );
      const data = res.data;
      if (res.status >= 200 && res.status < 300) setRecipients(data.data || []);
    } catch {
      // Ignore
    }
  }

  async function handleSave() {
    if (!editing?.destination) {
      toast.add({
        title: 'Missing destination',
        description: 'Destination address/number is required.',
        type: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const isNew = !editing.id;
      const url = isNew
        ? '/api/admin/notifications/recipients'
        : `/api/admin/notifications/recipients/${editing.id}`;
      const method = isNew ? 'POST' : 'PATCH';

      const res = await apiClient(url.replace(/^\/api(?=\/)/, ''), {
        method: method,
        data: editing,
        validateStatus: () => true,
      });

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Save failed',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({
        title: isNew ? 'Recipient added' : 'Recipient updated',
        type: 'success',
      });
      setIsDialogOpen(false);
      setEditing(null);
      await refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to save recipient.',
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(recipient: RecipientDTO) {
    if (
      !(await confirm({
        title: 'Remove recipient?',
        description: `Are you sure you want to remove recipient ${recipient.destination}?`,
        confirmLabel: 'Remove recipient',
        tone: 'danger',
      }))
    )
      return;

    try {
      const res = await apiClient(
        `/api/admin/notifications/recipients/${recipient.id}`.replace(
          /^\/api(?=\/)/,
          '',
        ),
        { method: 'DELETE', validateStatus: () => true },
      );
      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Action blocked',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({ title: 'Recipient removed', type: 'success' });
      await refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to delete recipient.',
        type: 'error',
      });
    }
  }

  async function handleToggleActive(
    recipient: RecipientDTO,
    nextActive: boolean,
  ) {
    try {
      const res = await apiClient(
        `/api/admin/notifications/recipients/${recipient.id}`.replace(
          /^\/api(?=\/)/,
          '',
        ),
        {
          method: 'PATCH',
          data: { isActive: nextActive },
          validateStatus: () => true,
        },
      );
      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Cannot deactivate',
          description: data.message,
          type: 'error',
        });
        return;
      }
      await refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to update status.',
        type: 'error',
      });
    }
  }

  async function handleSendTest(id: string) {
    setTestingId(id);
    try {
      const res = await apiClient(
        `/api/admin/notifications/recipients/${id}/test`.replace(
          /^\/api(?=\/)/,
          '',
        ),
        { method: 'POST', validateStatus: () => true },
      );
      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Test alert failed',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({
        title: 'Test alert queued',
        description: data.message,
        type: 'success',
      });
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to trigger test alert.',
        type: 'error',
      });
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-h3 font-bold">Alert Recipients</h2>
          <p className="text-small text-muted-foreground">
            Staff members and desks notified of new bookings and incoming
            website enquiries.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditing({
              channel: 'email',
              destination: '',
              label: '',
              receivesBookings: true,
              receivesEnquiries: true,
              isActive: true,
            });
            setIsDialogOpen(true);
          }}
          className="min-h-11"
        >
          <Plus className="mr-1.5 size-4" /> Add recipient
        </Button>
      </div>

      {/* Recipient Cards */}
      <div className="space-y-3">
        {recipients.map((rec) => (
          <Card
            key={rec.id}
            className={`flex flex-col gap-3 rounded-card border border-line p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
              !rec.isActive ? 'bg-muted-foreground/5 opacity-70' : 'bg-card'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-1 grid size-10 shrink-0 place-items-center rounded-control bg-primary/10 text-primary">
                {rec.channel === 'email' ? (
                  <Mail className="size-5" />
                ) : (
                  <MessageSquare className="size-5" />
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold">
                    {rec.destination}
                  </span>
                  {rec.label && (
                    <span className="text-xs text-muted-foreground">
                      ({rec.label})
                    </span>
                  )}
                  {rec.channel !== 'email' && (
                    <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700">
                      Not connected
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium capitalize">
                    Channel: {rec.channel}
                  </span>
                  <span>•</span>
                  <span>
                    Alerts:{' '}
                    {[
                      rec.receivesBookings && 'Bookings',
                      rec.receivesEnquiries && 'Enquiries',
                    ]
                      .filter(Boolean)
                      .join(' & ') || 'None'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              {rec.channel === 'email' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={testingId === rec.id}
                  onClick={() => handleSendTest(rec.id)}
                  className="min-h-11"
                >
                  <Send className="mr-1.5 size-3.5" /> Test alert
                </Button>
              )}

              <Switch
                checked={rec.isActive}
                onCheckedChange={(checked) => handleToggleActive(rec, checked)}
                aria-label={`Toggle active state for ${rec.destination}`}
              />

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(rec);
                  setIsDialogOpen(true);
                }}
                className="min-h-11"
              >
                Edit
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(rec)}
                className="min-h-11 text-destructive hover:bg-destructive/10"
                aria-label={`Remove recipient ${rec.destination}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </Card>
        ))}

        {recipients.length === 0 && (
          <div className="rounded-card border border-dashed border-line py-12 text-center text-muted-foreground">
            No notification recipients configured.
          </div>
        )}
      </div>

      {/* Recipient Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? 'Edit Recipient' : 'Add Alert Recipient'}
            </DialogTitle>
            <DialogDescription>
              Configure who receives automated emails and staff notifications.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="channelSelect">Channel *</Label>
              <Select
                value={editing?.channel || 'email'}
                onValueChange={(val) =>
                  setEditing((prev) => ({
                    ...prev,
                    channel: val as 'email' | 'whatsapp' | 'sms',
                  }))
                }
              >
                <SelectTrigger id="channelSelect" className="mt-1 min-h-11">
                  <SelectValue placeholder="Select channel" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="whatsapp">
                    WhatsApp (Not connected)
                  </SelectItem>
                  <SelectItem value="sms">SMS (Not connected)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="destinationInput">
                {editing?.channel === 'email'
                  ? 'Email Address *'
                  : 'E.164 Phone Number *'}
              </Label>
              <Input
                id="destinationInput"
                type={editing?.channel === 'email' ? 'email' : 'tel'}
                value={editing?.destination || ''}
                onChange={(e) =>
                  setEditing((prev) => ({
                    ...prev,
                    destination: e.target.value,
                  }))
                }
                placeholder={
                  editing?.channel === 'email'
                    ? 'reservations@delahotel.com'
                    : '+2348012345678'
                }
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="labelInput">Label / Role (Optional)</Label>
              <Input
                id="labelInput"
                value={editing?.label || ''}
                onChange={(e) =>
                  setEditing((prev) => ({ ...prev, label: e.target.value }))
                }
                placeholder="e.g. Front Desk Manager, Night Duty"
                className="mt-1 min-h-11"
              />
            </div>

            <div className="space-y-2 pt-2">
              <Label className="text-small font-semibold">Alert Types</Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="chkBooking"
                  checked={editing?.receivesBookings}
                  onCheckedChange={(checked) =>
                    setEditing((prev) => ({
                      ...prev,
                      receivesBookings: Boolean(checked),
                    }))
                  }
                />
                <Label
                  htmlFor="chkBooking"
                  className="cursor-pointer text-small"
                >
                  Receive new reservation alerts
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="chkEnquiry"
                  checked={editing?.receivesEnquiries}
                  onCheckedChange={(checked) =>
                    setEditing((prev) => ({
                      ...prev,
                      receivesEnquiries: Boolean(checked),
                    }))
                  }
                />
                <Label
                  htmlFor="chkEnquiry"
                  className="cursor-pointer text-small"
                >
                  Receive guest website enquiry alerts
                </Label>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" loading={isSubmitting} onClick={handleSave}>
              Save Recipient
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
