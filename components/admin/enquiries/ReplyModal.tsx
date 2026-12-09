/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Info,
  Mail,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { useReplyToEnquiry } from '@/hooks/services/admin/use-enquiries';
import {
  DEFAULT_ENQUIRY_TEMPLATES,
  resolveEnquiryTemplate,
  type EnquiryTemplateVariables,
} from '@/lib/enquiries/template-resolver';
import { EnquiryReplyFormSchema } from '@/schemas/enquiries-admin.schema';
import type { EnquiryDetailDTO } from '@/types/enquiries-admin.types';

interface ReplyModalProps {
  enquiry: EnquiryDetailDTO;
  hotelName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ReplyModal({
  enquiry,
  hotelName,
  isOpen,
  onClose,
}: ReplyModalProps) {
  const replyToEnquiryMutation = useReplyToEnquiry();

  const form = useForm<
    z.input<typeof EnquiryReplyFormSchema>,
    unknown,
    z.output<typeof EnquiryReplyFormSchema>
  >({
    resolver: zodResolver(EnquiryReplyFormSchema),
    defaultValues: {
      channel: 'email',
      subject: '',
      body: '',
      selectedTemplateKey: 'none',
      closeAfterSending: false,
    },
  });
  const retryRef = useRef<{ payload: string; key: string } | null>(null);
  function replyKey(payload: unknown) {
    const serialized = JSON.stringify(payload);
    if (retryRef.current?.payload !== serialized)
      retryRef.current = { payload: serialized, key: crypto.randomUUID() };
    return retryRef.current.key;
  }
  const channel =
    useWatch({ control: form.control, name: 'channel' }) ?? 'email';
  const setChannel = (
    value: z.input<typeof EnquiryReplyFormSchema>['channel'],
  ) => form.setValue('channel', value, { shouldDirty: true });
  const subject = useWatch({ control: form.control, name: 'subject' }) ?? '';
  const setSubject = (
    value: z.input<typeof EnquiryReplyFormSchema>['subject'],
  ) => form.setValue('subject', value, { shouldDirty: true });
  const body = useWatch({ control: form.control, name: 'body' }) ?? '';
  const setBody = (value: z.input<typeof EnquiryReplyFormSchema>['body']) =>
    form.setValue('body', value, { shouldDirty: true });
  const selectedTemplateKey =
    useWatch({ control: form.control, name: 'selectedTemplateKey' }) ?? 'none';
  const setSelectedTemplateKey = (
    value: z.input<typeof EnquiryReplyFormSchema>['selectedTemplateKey'],
  ) => form.setValue('selectedTemplateKey', value, { shouldDirty: true });
  const closeAfterSending =
    useWatch({ control: form.control, name: 'closeAfterSending' }) ?? false;
  const setCloseAfterSending = (
    value: z.input<typeof EnquiryReplyFormSchema>['closeAfterSending'],
  ) => form.setValue('closeAfterSending', value, { shouldDirty: true });
  const [previewMode, setPreviewMode] = useState(false);

  const isSending =
    form.formState.isSubmitting || replyToEnquiryMutation.isPending;
  const [error, setError] = useState<string | null>(null);
  const [unresolvedPlaceholders, setUnresolvedPlaceholders] = useState<
    string[]
  >([]);
  const [whatsAppOpened, setWhatsAppOpened] = useState(false);

  const storageKey = `enquiry_reply_draft_${enquiry.id}_${channel}`;

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setUnresolvedPlaceholders([]);
    setWhatsAppOpened(false);

    const savedDraft =
      typeof window !== 'undefined' ? localStorage.getItem(storageKey) : null;
    if (savedDraft) {
      form.setValue('body', savedDraft);
    } else {
      form.setValue('body', '');
    }

    const defaultSubject = `Re: ${enquiry.subject || `your enquiry at ${hotelName}`}`;
    form.setValue('subject', defaultSubject);
  }, [
    isOpen,
    enquiry.id,
    channel,
    storageKey,
    enquiry.subject,
    hotelName,
    form,
  ]);

  function handleBodyChange(text: string) {
    setBody(text);
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, text);
    }
  }

  function applyTemplate(templateKey: string | null) {
    if (!templateKey) return;
    setSelectedTemplateKey(templateKey);
    const tmpl = DEFAULT_ENQUIRY_TEMPLATES.find((t) => t.key === templateKey);
    if (!tmpl) return;

    const vars: EnquiryTemplateVariables = {
      guest_name: enquiry.name || '[Guest Name]',
      hotel_name: hotelName,
      check_in: enquiry.checkIn || '[Check-in Date]',
      check_out: enquiry.checkOut || '[Check-out Date]',
      room_type: enquiry.roomTypeInterest || '[Room Type]',
      guests: enquiry.guests ?? '[Guest Count]',
      staff_name: 'Reservations Team',
    };

    const res = resolveEnquiryTemplate(tmpl.body, vars);
    if (res.success) {
      handleBodyChange(res.resolved);
      setUnresolvedPlaceholders([]);
    } else {
      handleBodyChange(tmpl.body);
      setUnresolvedPlaceholders(res.unresolved);
    }

    if (tmpl.subject) {
      const subRes = resolveEnquiryTemplate(tmpl.subject, vars);
      if (subRes.success) setSubject(subRes.resolved);
    }
  }

  async function sendEmail() {
    if (replyToEnquiryMutation.isPending) return;
    setError(null);
    try {
      await replyToEnquiryMutation.mutateAsync([
        enquiry.id,
        {
          channel: 'email',
          subject,
          body,
          templateKey:
            selectedTemplateKey !== 'none' ? selectedTemplateKey : undefined,
          closeAfterSending,
          idempotencyKey: replyKey({
            channel,
            subject,
            body,
            closeAfterSending,
            selectedTemplateKey,
          }),
        },
      ]);

      toast.add({
        title: 'Reply queued',
        description: `Email reply queued for ${enquiry.email}.`,
        type: 'success',
      });

      if (typeof window !== 'undefined') {
        localStorage.removeItem(storageKey);
      }

      retryRef.current = null;
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.FAILED_TO_SEND_REPLY,
      );
    }
  }

  function openWhatsApp() {
    if (!enquiry.phone) {
      setError(
        ERROR_MESSAGES.CANNOT_OPEN_WHATSAPP_GUEST_PHONE_NUMBER_IS_MISSING,
      );
      return;
    }

    const cleanPhone = enquiry.phone.replace(/[^0-9]/g, '');
    const encodedText = encodeURIComponent(body);
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodedText}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setWhatsAppOpened(true);
  }

  async function confirmWhatsAppSent() {
    setError(null);

    try {
      await replyToEnquiryMutation.mutateAsync([
        enquiry.id,
        {
          channel: 'whatsapp',
          body,
          closeAfterSending,
          idempotencyKey: replyKey({
            channel,
            subject,
            body,
            closeAfterSending,
            selectedTemplateKey,
          }),
        },
      ]);

      toast.add({
        title: 'WhatsApp reply recorded',
        description: 'Reply registered and enquiry status updated.',
        type: 'success',
      });

      if (typeof window !== 'undefined') {
        localStorage.removeItem(storageKey);
      }

      retryRef.current = null;
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.FAILED_TO_RECORD_REPLY,
      );
    }
  }

  if (!isOpen) return null;

  const handleSendEmail = (event?: React.BaseSyntheticEvent) =>
    form.handleSubmit(sendEmail)(event);
  const handleOpenWhatsApp = form.handleSubmit(openWhatsApp);
  const handleConfirmWhatsAppSent = (event?: React.BaseSyntheticEvent) =>
    form.handleSubmit(confirmWhatsAppSent)(event);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSending) onClose();
      }}
    >
      <DialogContent size="2xl" showCloseButton={false}>
        <div className="flex items-center justify-between border-b border-line bg-muted/50 px-6 py-4">
          <div>
            <DialogTitle
              id="reply-modal-title"
              className="font-display text-h3 text-foreground"
            >
              Reply to {enquiry.name}
            </DialogTitle>
            <p className="mt-0.5 text-caption text-muted-foreground">
              Enquiry ID: {enquiry.id.slice(0, 8)} • Type: {enquiry.type}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close reply panel"
          >
            <X className="size-5" />
          </Button>
        </div>

        <form
          id="enquiry-reply-form"
          noValidate
          onSubmit={handleSendEmail}
          className="flex-1 space-y-5 overflow-y-auto p-6"
        >
          <fieldset disabled={isSending} className="contents">
            <div className="flex items-start gap-2.5 rounded-lg border border-departures/60 bg-departures/60 p-3 text-caption text-departures">
              <Info className="mt-0.5 size-4 shrink-0 text-departures" />
              <div>
                <span className="font-semibold">Note on replies:</span> Guest
                replies will arrive directly in the hotel&apos;s email inbox or
                WhatsApp phone, not in this application.
              </div>
            </div>

            <div className="flex items-center gap-2 border-b border-line pb-3">
              <Button
                type="button"
                variant={channel === 'email' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setChannel('email');
                  setError(null);
                }}
                className="h-8 gap-1.5 text-caption"
              >
                <Mail className="size-3.5" />
                Email ({enquiry.email})
              </Button>

              <Button
                type="button"
                variant={channel === 'whatsapp' ? 'primary' : 'secondary'}
                size="sm"
                disabled={!enquiry.phone}
                onClick={() => {
                  setChannel('whatsapp');
                  setError(null);
                }}
                className="h-8 gap-1.5 text-caption"
              >
                <MessageSquare className="size-3.5" />
                WhatsApp {enquiry.phone ? `(${enquiry.phone})` : '(No phone)'}
              </Button>
            </div>

            <div>
              <Label className="mb-1 block text-caption font-semibold">
                Insert Quick-Reply Template
              </Label>
              <>
                <Controller
                  control={form.control}
                  name="selectedTemplateKey"
                  render={({ field }) => (
                    <Select
                      value={selectedTemplateKey}
                      onValueChange={applyTemplate}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        onBlur={field.onBlur}
                        className="h-9 text-caption"
                      >
                        <SelectValue placeholder="Choose a template..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          Custom Message (No template)
                        </SelectItem>
                        {DEFAULT_ENQUIRY_TEMPLATES.filter(
                          (t) => t.channel === channel || t.channel === 'email',
                        ).map((tmpl) => (
                          <SelectItem key={tmpl.key} value={tmpl.key}>
                            {tmpl.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.getFieldState('selectedTemplateKey', form.formState)
                  .error && (
                  <p
                    id="ReplyModal-selectedTemplateKey-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('selectedTemplateKey', form.formState)
                        .error?.message
                    }
                  </p>
                )}
              </>
            </div>

            <p className="text-caption text-muted-foreground">
              Review the message and replace all [square-bracket fields] before
              sending. Availability, rates and payment terms must be verified.
            </p>

            {channel === 'email' && (
              <div>
                <Label className="mb-1 block text-caption font-semibold">
                  Subject Line
                </Label>
                <>
                  <Input
                    {...form.register('subject')}
                    id="ReplyModal-subject"
                    aria-label="subject"
                    aria-invalid={Boolean(
                      form.getFieldState('subject', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('subject', form.formState).error
                        ? 'ReplyModal-subject-validation-error'
                        : undefined
                    }
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject line"
                    className="h-9 text-caption"
                  />
                  {form.getFieldState('subject', form.formState).error && (
                    <p
                      id="ReplyModal-subject-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('subject', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <Label className="text-caption font-semibold">
                  Message Body
                </Label>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setPreviewMode(!previewMode)}
                  className="text-caption font-semibold text-brand-ink hover:underline"
                >
                  {previewMode ? 'Edit message' : 'Live preview'}
                </Button>
              </div>

              {previewMode ? (
                <div className="min-h-[160px] rounded-lg border border-line bg-muted p-4 font-sans text-caption leading-relaxed whitespace-pre-wrap">
                  {body || (
                    <span className="text-muted-foreground italic">
                      No message composed yet.
                    </span>
                  )}
                </div>
              ) : (
                <>
                  <Textarea
                    {...form.register('body')}
                    id="ReplyModal-body"
                    aria-label="body"
                    aria-invalid={Boolean(
                      form.getFieldState('body', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('body', form.formState).error
                        ? 'ReplyModal-body-validation-error'
                        : undefined
                    }
                    rows={7}
                    value={body}
                    onChange={(e) => handleBodyChange(e.target.value)}
                    placeholder="Type your response here..."
                    className="font-sans text-caption leading-relaxed"
                  />
                  {form.getFieldState('body', form.formState).error && (
                    <p
                      id="ReplyModal-body-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('body', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              )}
            </div>

            {unresolvedPlaceholders.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-caption text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Unresolved placeholders detected:
                  </p>
                  <p className="mt-0.5">{unresolvedPlaceholders.join(', ')}</p>
                  <p className="mt-1 text-caption text-muted-foreground">
                    Replace these tags with guest or hotel details before
                    sending.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <>
                <Controller
                  control={form.control}
                  name="closeAfterSending"
                  render={({ field }) => (
                    <Checkbox
                      ref={field.ref}
                      onBlur={field.onBlur}
                      id="close-after-send"
                      checked={closeAfterSending}
                      onCheckedChange={(checked) =>
                        setCloseAfterSending(Boolean(checked))
                      }
                    />
                  )}
                />
                {form.getFieldState('closeAfterSending', form.formState)
                  .error && (
                  <p
                    id="close-after-send-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('closeAfterSending', form.formState)
                        .error?.message
                    }
                  </p>
                )}
              </>
              <Label
                htmlFor="close-after-send"
                className="cursor-pointer text-caption font-medium"
              >
                Close this enquiry after sending reply
              </Label>
            </div>

            {error && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-caption text-destructive">
                {error}
              </div>
            )}
          </fieldset>
        </form>

        <div className="flex items-center justify-between border-t border-line bg-muted/50 px-6 py-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isSending}
          >
            Cancel
          </Button>

          {channel === 'email' ? (
            <Button
              type="submit"
              form="enquiry-reply-form"
              disabled={isSending || !body.trim()}
              className="gap-2 text-caption"
            >
              {isSending ? (
                <>
                  <Spinner className="size-3.5 animate-spin" />
                  Sending email...
                </>
              ) : (
                <>
                  <Send className="size-3.5" />
                  Send Email Reply
                </>
              )}
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleOpenWhatsApp}
                className="gap-1.5 text-caption"
              >
                <ExternalLink className="size-3.5" />
                Open WhatsApp
              </Button>

              <Button
                onClick={handleConfirmWhatsAppSent}
                disabled={isSending || !whatsAppOpened}
                className="gap-1.5 text-caption"
              >
                {isSending ? (
                  <>
                    <Spinner className="size-3.5 animate-spin" />
                    Recording...
                  </>
                ) : (
                  <>
                    <CheckCircle className="size-3.5" />
                    Mark as Sent
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
