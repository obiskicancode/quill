'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  Clock,
  EyeOff,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  User,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { useAddEnquiryNote } from '@/hooks/services/admin/use-enquiries';
import { EnquiryNoteFormSchema } from '@/schemas/enquiries-admin.schema';
import type { EnquiryNoteInput } from '@/schemas/enquiries-admin.schema';
import type { EnquiryTimelineItem } from '@/types/enquiries-admin.types';

interface ConversationTimelineProps {
  enquiryId: string;
  timeline: EnquiryTimelineItem[];
}

/**
 * Safely renders plain text message with preserved newlines and auto-linkified safe URLs.
 */
function SafePlainText({ text }: { text: string }) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return (
    <div className="font-sans text-body leading-relaxed break-words whitespace-pre-wrap text-foreground">
      {parts.map((part, i) => {
        if (part.match(urlRegex)) {
          return (
            <a
              key={i}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium break-all text-brand-ink hover:underline"
            >
              {part}
            </a>
          );
        }
        return part;
      })}
    </div>
  );
}

export function ConversationTimeline({
  enquiryId,
  timeline,
}: ConversationTimelineProps) {
  const addEnquiryNoteMutation = useAddEnquiryNote();

  const form = useForm<EnquiryNoteInput>({
    resolver: zodResolver(EnquiryNoteFormSchema),
    defaultValues: { body: '' },
  });
  const noteText = useWatch({ control: form.control, name: 'body' });
  const isSubmittingNote =
    form.formState.isSubmitting || addEnquiryNoteMutation.isPending;

  async function handleAddNote(values: EnquiryNoteInput) {
    if (addEnquiryNoteMutation.isPending) return;
    try {
      await addEnquiryNoteMutation.mutateAsync([
        enquiryId,
        {
          body: values.body,
        },
      ]);

      form.reset();
      toast.add({
        title: 'Note added',
        description: 'Internal note saved to enquiry timeline.',
        type: 'success',
      });
    } catch (err: unknown) {
      toast.add({
        title: ERROR_MESSAGES.FAILED_TO_ADD_NOTE,
        description:
          err instanceof Error ? err.message : ERROR_MESSAGES.ERROR_ADDING_NOTE,
        type: 'error',
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-small font-bold text-foreground">
          Conversation &amp; Internal Notes
        </h3>
        <span className="text-caption text-muted-foreground">
          {timeline.length} {timeline.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <ol
        className="relative ml-3.5 list-none space-y-4 border-l border-line"
        aria-label="Enquiry conversation history"
      >
        {timeline.map((item) => {
          const isOriginal = item.kind === 'original';
          const isNote = item.kind === 'note';
          const isReply = item.kind === 'reply';

          let icon = <User className="size-3 text-muted-foreground" />;
          let headerBadge = null;

          if (isOriginal) {
            icon = <MessageSquare className="size-3 text-brand-ink" />;
          } else if (isNote) {
            icon = <Lock className="size-3 text-warning" />;
            headerBadge = (
              <span className="inline-flex items-center gap-1 rounded-control border border-warning/20 bg-warning/10 px-1.5 py-0.5 text-caption font-bold text-warning">
                <EyeOff className="size-2.5" />
                Only visible to staff
              </span>
            );
          } else if (isReply) {
            icon =
              item.channel === 'whatsapp' ? (
                <MessageSquare className="size-3 text-success" />
              ) : (
                <Mail className="size-3 text-departures" />
              );
            headerBadge = (
              <span className="inline-flex items-center gap-1 rounded-control border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-caption font-bold text-brand-ink">
                Sent via {item.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}
              </span>
            );
          }

          return (
            <li key={item.id} className="relative pl-6">
              <div
                className={`absolute top-1 -left-2.5 flex size-5 items-center justify-center rounded-full border bg-card shadow-xs ${
                  isNote
                    ? 'border-warning/20'
                    : isReply
                      ? 'border-primary/40'
                      : 'border-line'
                }`}
                aria-hidden="true"
              >
                {icon}
              </div>

              <div
                className={`rounded-xl border p-3.5 shadow-xs ${
                  isNote
                    ? 'border-warning/20 bg-warning/5'
                    : isReply
                      ? 'border-line bg-muted'
                      : 'border-line bg-card'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-caption font-semibold text-foreground">
                      {item.authorName || 'Guest'}
                    </span>
                    {item.authorRole && (
                      <span className="text-caption tracking-wider text-muted-foreground uppercase">
                        ({item.authorRole})
                      </span>
                    )}
                    {headerBadge}
                  </div>

                  <div className="flex items-center gap-1 text-caption text-muted-foreground">
                    <Clock className="size-3" />
                    <time dateTime={item.createdAt}>
                      {new Date(item.createdAt).toLocaleString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  </div>
                </div>

                <SafePlainText text={item.body} />
              </div>
            </li>
          );
        })}
      </ol>

      <Card className="mt-4 border-line bg-card p-3.5 shadow-xs">
        <form
          noValidate
          onSubmit={form.handleSubmit(handleAddNote)}
          className="space-y-2.5"
        >
          <fieldset disabled={isSubmittingNote} className="contents">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-caption font-semibold text-foreground">
                <Lock className="size-3 text-warning" />
                Add internal note
              </span>
              <span className="text-caption text-muted-foreground">
                Staff only
              </span>
            </div>

            <Textarea
              rows={2}
              placeholder="Record follow-up notes, special requirements, or phone call summaries..."
              id="internal-note"
              aria-label="Internal note"
              aria-invalid={Boolean(form.formState.errors.body)}
              aria-describedby={
                form.formState.errors.body ? 'internal-note-error' : undefined
              }
              {...form.register('body')}
              className="resize-none text-caption"
            />

            {form.formState.errors.body && (
              <p
                id="internal-note-error"
                role="alert"
                className="text-caption text-destructive"
              >
                {form.formState.errors.body.message}
              </p>
            )}
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={isSubmittingNote || !noteText.trim()}
                className="h-7 gap-1.5 px-3 text-caption"
              >
                {isSubmittingNote ? (
                  <>
                    <Spinner className="size-3 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Plus className="size-3" />
                    Save Note
                  </>
                )}
              </Button>
            </div>
          </fieldset>
        </form>
      </Card>
    </div>
  );
}
