'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { ServiceError } from '@/app/api/services/base.service';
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
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useDeleteRecipient,
  useRecipients,
  useSaveRecipient,
  useTestRecipient,
  useUpdateRecipient,
} from '@/hooks/services/admin/use-settings';
import { RecipientInputSchema } from '@/schemas/settings-admin.schema';
import type { RecipientDTO } from '@/types/settings-admin.types';

interface RecipientsClientProps {
  initialRecipients: RecipientDTO[];
}

export function RecipientsClient({ initialRecipients }: RecipientsClientProps) {
  const saveRecipientMutation = useSaveRecipient();
  const deleteRecipientMutation = useDeleteRecipient();
  const updateRecipientMutation = useUpdateRecipient();
  const testRecipientMutation = useTestRecipient();

  const confirm = useConfirm();
  const recipientsQuery = useRecipients(initialRecipients);
  const recipients = recipientsQuery.data;
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const form = useForm<
    z.input<typeof RecipientInputSchema>,
    unknown,
    z.output<typeof RecipientInputSchema>
  >({
    resolver: zodResolver(RecipientInputSchema),
    defaultValues: {
      channel: 'email',
      destination: '',
      label: '',
      receivesBookings: true,
      receivesEnquiries: true,
      isActive: true,
    },
  });
  const [editingId, setEditingId] = useState<string | undefined>();
  const editing = { ...useWatch({ control: form.control }), id: editingId };
  function setEditing(value: Partial<RecipientDTO> | null) {
    setEditingId(value?.id);
    form.reset({
      ...{
        channel: 'email',
        destination: '',
        label: '',
        receivesBookings: true,
        receivesEnquiries: true,
        isActive: true,
      },
      ...value,
    });
  }
  const isSubmitting =
    form.formState.isSubmitting || saveRecipientMutation.isPending;
  const [testingId, setTestingId] = useState<string | null>(null);

  async function refresh() {
    await recipientsQuery.refetch();
  }

  async function submitEditor(values: z.output<typeof RecipientInputSchema>) {
    if (saveRecipientMutation.isPending) return;
    try {
      const isNew = !editing.id;

      await saveRecipientMutation.mutateAsync([editingId, values]);

      toast.add({
        title: isNew ? 'Recipient added' : 'Recipient updated',
        type: 'success',
      });
      setIsDialogOpen(false);
      setEditing(null);
      await refresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_SAVE_RECIPIENT,
        type: 'error',
      });
    }
  }

  const handleSave = form.handleSubmit(submitEditor);

  async function handleDelete(recipient: RecipientDTO) {
    if (deleteRecipientMutation.isPending) return;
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
      await deleteRecipientMutation.mutateAsync([recipient.id]);

      toast.add({ title: 'Recipient removed', type: 'success' });
      await refresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_DELETE_RECIPIENT,
        type: 'error',
      });
    }
  }

  async function handleToggleActive(
    recipient: RecipientDTO,
    nextActive: boolean,
  ) {
    if (updateRecipientMutation.isPending) return;
    try {
      await updateRecipientMutation.mutateAsync([recipient.id, nextActive]);

      await refresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_UPDATE_STATUS,
        type: 'error',
      });
    }
  }

  async function handleSendTest(id: string) {
    setTestingId(id);
    try {
      const res = await testRecipientMutation.mutateAsync([id]);
      const data = res.data;

      toast.add({
        title: 'Test alert queued',
        description: data.message,
        type: 'success',
      });
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_TRIGGER_TEST_ALERT,
        type: 'error',
      });
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col flex-wrap gap-2 sm:flex-row sm:items-center sm:justify-between">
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

      <div className="space-y-3">
        {recipients.map((rec) => (
          <Card
            key={rec.id}
            className={`flex flex-col flex-wrap gap-3 rounded-card border border-line p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
              !rec.isActive ? 'bg-muted-foreground/5 opacity-70' : 'bg-card'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-1 grid size-10 shrink-0 place-items-center rounded-control bg-primary/10 text-brand-ink">
                {rec.channel === 'email' ? (
                  <Mail className="size-5" />
                ) : (
                  <MessageSquare className="size-5" />
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-body font-semibold">
                    {rec.destination}
                  </span>
                  {rec.label && (
                    <span className="text-caption text-muted-foreground">
                      ({rec.label})
                    </span>
                  )}
                  {rec.channel !== 'email' && (
                    <span className="rounded-full bg-warning/10 px-2 py-0.5 text-caption font-semibold text-warning">
                      Not connected
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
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

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!isSubmitting) setIsDialogOpen(open);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Edit Recipient' : 'Add Alert Recipient'}
            </DialogTitle>
            <DialogDescription>
              Configure who receives automated emails and staff notifications.
            </DialogDescription>
          </DialogHeader>
          <form
            id="RecipientsClient-form"
            noValidate
            onSubmit={handleSave}
            className="space-y-4 py-2"
          >
            <fieldset disabled={isSubmitting} className="contents">
              <div>
                <Label htmlFor="channelSelect">Channel *</Label>
                <Controller
                  control={form.control}
                  name="channel"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="channelSelect"
                        onBlur={field.onBlur}
                        ref={field.ref}
                        className="mt-1 min-h-11"
                      >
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
                  )}
                />
              </div>
              <div>
                <Label htmlFor="destinationInput">
                  {editing.channel === 'email'
                    ? 'Email Address *'
                    : 'E.164 Phone Number *'}
                </Label>
                <>
                  <Input
                    aria-invalid={Boolean(
                      form.getFieldState('destination', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('destination', form.formState).error
                        ? 'destinationInput-validation-error'
                        : undefined
                    }
                    id="destinationInput"
                    type={editing.channel === 'email' ? 'email' : 'tel'}
                    {...form.register('destination')}
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('destination', form.formState).error && (
                    <p
                      id="destinationInput-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('destination', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
              <div>
                <Label htmlFor="labelInput">Label / Role (Optional)</Label>
                <>
                  <Input
                    aria-invalid={Boolean(
                      form.getFieldState('label', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('label', form.formState).error
                        ? 'labelInput-validation-error'
                        : undefined
                    }
                    id="labelInput"
                    {...form.register('label')}
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('label', form.formState).error && (
                    <p
                      id="labelInput-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('label', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
              <div className="space-y-2 pt-2">
                <Label className="text-small font-semibold">Alert Types</Label>
                <div className="flex items-center gap-2">
                  <Controller
                    control={form.control}
                    name="receivesBookings"
                    render={({ field }) => (
                      <Checkbox
                        id="chkBooking"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        ref={field.ref}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                  <Label htmlFor="chkBooking">
                    Receive new reservation alerts
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Controller
                    control={form.control}
                    name="receivesEnquiries"
                    render={({ field }) => (
                      <Checkbox
                        id="chkEnquiry"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        ref={field.ref}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                  <Label htmlFor="chkEnquiry">
                    Receive guest website enquiry alerts
                  </Label>
                </div>
              </div>
            </fieldset>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => setIsDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="RecipientsClient-form"
              loading={isSubmitting}
            >
              Save Recipient
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
