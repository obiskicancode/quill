/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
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
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  DEFAULT_ENQUIRY_TEMPLATES,
  resolveEnquiryTemplate,
  type EnquiryTemplateVariables,
} from '@/lib/enquiries/template-resolver';
import type { EnquiryDetailDTO } from '@/types/enquiries-admin.types';

interface ReplyModalProps {
  enquiry: EnquiryDetailDTO;
  hotelName: string;
  isOpen: boolean;
  onClose: () => void;
  onReplySuccess: () => void;
}

export function ReplyModal({
  enquiry,
  hotelName,
  isOpen,
  onClose,
  onReplySuccess,
}: ReplyModalProps) {
  const retryRef = useRef<{ payload: string; key: string } | null>(null);
  function replyKey(payload: unknown) {
    const serialized = JSON.stringify(payload);
    if (retryRef.current?.payload !== serialized)
      retryRef.current = { payload: serialized, key: crypto.randomUUID() };
    return retryRef.current.key;
  }
  const [channel, setChannel] = useState<'email' | 'whatsapp'>('email');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [selectedTemplateKey, setSelectedTemplateKey] =
    useState<string>('none');
  const [closeAfterSending, setCloseAfterSending] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unresolvedPlaceholders, setUnresolvedPlaceholders] = useState<
    string[]
  >([]);
  const [whatsAppOpened, setWhatsAppOpened] = useState(false);

  const storageKey = `enquiry_reply_draft_${enquiry.id}_${channel}`;

  // Restore draft or initialize default values on open
  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setUnresolvedPlaceholders([]);
    setWhatsAppOpened(false);

    const savedDraft =
      typeof window !== 'undefined' ? localStorage.getItem(storageKey) : null;
    if (savedDraft) {
      setBody(savedDraft);
    } else {
      setBody('');
    }

    const defaultSubject = `Re: ${enquiry.subject || `your enquiry at ${hotelName}`}`;
    setSubject(defaultSubject);
  }, [isOpen, enquiry.id, channel, storageKey, enquiry.subject, hotelName]);

  // Persist draft to localStorage on change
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
      guest_name: enquiry.name,
      hotel_name: hotelName,
      check_in: enquiry.checkIn,
      check_out: enquiry.checkOut,
      room_type: enquiry.roomTypeInterest || 'Deluxe Room',
      guests: enquiry.guests ?? 1,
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

  async function handleSendEmail() {
    if (!body.trim()) {
      setError('Please provide a message body before sending.');
      return;
    }

    // Check for any remaining unresolved {{placeholders}}
    const remaining = body.match(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g);
    if (remaining && remaining.length > 0) {
      setUnresolvedPlaceholders(remaining);
      setError(
        `Please resolve all template placeholders before sending: ${remaining.join(', ')}`,
      );
      return;
    }

    setIsSending(true);
    setError(null);

    try {
      await adminService.replyToEnquiry(enquiry.id, {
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
      });

      toast.add({
        title: 'Reply queued',
        description: `Email reply queued for ${enquiry.email}.`,
        type: 'success',
      });

      // Clear draft
      if (typeof window !== 'undefined') {
        localStorage.removeItem(storageKey);
      }

      retryRef.current = null;
      onReplySuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setIsSending(false);
    }
  }

  function handleOpenWhatsApp() {
    if (!enquiry.phone) {
      setError('Cannot open WhatsApp: guest phone number is missing.');
      return;
    }

    // Check placeholders
    const remaining = body.match(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g);
    if (remaining && remaining.length > 0) {
      setUnresolvedPlaceholders(remaining);
      setError(
        `Please resolve all template placeholders before sending: ${remaining.join(', ')}`,
      );
      return;
    }

    const cleanPhone = enquiry.phone.replace(/[^0-9]/g, '');
    const encodedText = encodeURIComponent(body);
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodedText}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setWhatsAppOpened(true);
  }

  async function handleConfirmWhatsAppSent() {
    setIsSending(true);
    setError(null);

    try {
      await adminService.replyToEnquiry(enquiry.id, {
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
      });

      toast.add({
        title: 'WhatsApp reply recorded',
        description: 'Reply registered and enquiry status updated.',
        type: 'success',
      });

      if (typeof window !== 'undefined') {
        localStorage.removeItem(storageKey);
      }

      retryRef.current = null;
      onReplySuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to record reply');
    } finally {
      setIsSending(false);
    }
  }

  if (!isOpen) return null;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSending) onClose();
      }}
    >
      <DialogContent size="2xl" showCloseButton={false}>
        {/* Modal Header */}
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
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close reply panel"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Important Channel Notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200/60 bg-blue-50/60 p-3 text-xs text-blue-900 dark:border-blue-800/40 dark:bg-blue-950/20 dark:text-blue-200">
            <Info className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <div>
              <span className="font-semibold">Note on replies:</span> Guest
              replies will arrive directly in the hotel&apos;s email inbox or
              WhatsApp phone, not in this application.
            </div>
          </div>

          {/* Channel Selector */}
          <div className="flex items-center gap-2 border-b border-line pb-3">
            <Button
              type="button"
              variant={channel === 'email' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setChannel('email');
                setError(null);
              }}
              className="h-8 gap-1.5 text-xs"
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
              className="h-8 gap-1.5 text-xs"
            >
              <MessageSquare className="size-3.5" />
              WhatsApp {enquiry.phone ? `(${enquiry.phone})` : '(No phone)'}
            </Button>
          </div>

          {/* Template Picker */}
          <div>
            <Label className="mb-1 block text-xs font-semibold">
              Insert Quick-Reply Template
            </Label>
            <Select value={selectedTemplateKey} onValueChange={applyTemplate}>
              <SelectTrigger className="h-9 text-xs">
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
          </div>

          {/* Email Subject Field */}
          {channel === 'email' && (
            <div>
              <Label className="mb-1 block text-xs font-semibold">
                Subject Line
              </Label>
              <Input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject line"
                className="h-9 text-xs"
              />
            </div>
          )}

          {/* Body / Live Preview Tabs */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <Label className="text-xs font-semibold">Message Body</Label>
              <button
                type="button"
                onClick={() => setPreviewMode(!previewMode)}
                className="text-xs font-semibold text-brand hover:underline"
              >
                {previewMode ? 'Edit message' : 'Live preview'}
              </button>
            </div>

            {previewMode ? (
              <div className="min-h-[160px] rounded-lg border border-line bg-muted p-4 font-sans text-xs leading-relaxed whitespace-pre-wrap">
                {body || (
                  <span className="text-muted-foreground italic">
                    No message composed yet.
                  </span>
                )}
              </div>
            ) : (
              <Textarea
                rows={7}
                value={body}
                onChange={(e) => handleBodyChange(e.target.value)}
                placeholder="Type your response here..."
                className="font-sans text-xs leading-relaxed"
              />
            )}
          </div>

          {/* Unresolved Placeholders Warning */}
          {unresolvedPlaceholders.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Unresolved placeholders detected:
                </p>
                <p className="mt-0.5">{unresolvedPlaceholders.join(', ')}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Replace these tags with guest or hotel details before sending.
                </p>
              </div>
            </div>
          )}

          {/* Close After Sending Option */}
          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id="close-after-send"
              checked={closeAfterSending}
              onCheckedChange={(checked) =>
                setCloseAfterSending(Boolean(checked))
              }
            />
            <Label
              htmlFor="close-after-send"
              className="cursor-pointer text-xs font-medium"
            >
              Close this enquiry after sending reply
            </Label>
          </div>

          {/* Error Message */}
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </div>
          )}
        </div>

        {/* Modal Footer */}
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
              onClick={handleSendEmail}
              disabled={isSending || !body.trim()}
              className="gap-2 text-xs"
            >
              {isSending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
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
                className="gap-1.5 text-xs"
              >
                <ExternalLink className="size-3.5" />
                Open WhatsApp
              </Button>

              <Button
                onClick={handleConfirmWhatsAppSent}
                disabled={isSending || !whatsAppOpened}
                className="gap-1.5 text-xs"
              >
                {isSending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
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
