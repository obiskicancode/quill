'use client';

import {
  Clock,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  User,
} from 'lucide-react';
import React, { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import type { EnquiryTimelineItem } from '@/types/enquiries-admin.types';

interface ConversationTimelineProps {
  enquiryId: string;
  timeline: EnquiryTimelineItem[];
  onNoteAdded: () => void;
}

/**
 * Safely renders plain text message with preserved newlines and auto-linkified safe URLs.
 */
function SafePlainText({ text }: { text: string }) {
  // Regex to match URLs
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return (
    <div className="font-sans text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">
      {parts.map((part, i) => {
        if (part.match(urlRegex)) {
          return (
            <a
              key={i}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium break-all text-brand hover:underline"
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
  onNoteAdded,
}: ConversationTimelineProps) {
  const [noteText, setNoteText] = useState('');
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;

    setIsSubmittingNote(true);
    try {
      await adminService.addEnquiryNote(enquiryId, {
        body: noteText.trim(),
      });

      setNoteText('');
      toast.add({
        title: 'Note added',
        description: 'Internal note saved to enquiry timeline.',
        type: 'success',
      });
      onNoteAdded();
    } catch (err: unknown) {
      toast.add({
        title: 'Failed to add note',
        description: err instanceof Error ? err.message : 'Error adding note',
        type: 'error',
      });
    } finally {
      setIsSubmittingNote(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-bold text-foreground">
          Conversation &amp; Internal Notes
        </h3>
        <span className="text-caption text-muted-foreground">
          {timeline.length} {timeline.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {/* Timeline items list */}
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
            icon = <MessageSquare className="size-3 text-brand" />;
          } else if (isNote) {
            icon = <Lock className="size-3 text-amber-600" />;
            headerBadge = (
              <span className="py-0.2 inline-flex items-center gap-1 rounded border border-amber-500/20 bg-amber-500/10 px-1.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                <EyeOff className="size-2.5" />
                Only visible to staff
              </span>
            );
          } else if (isReply) {
            icon =
              item.channel === 'whatsapp' ? (
                <MessageSquare className="size-3 text-emerald-600" />
              ) : (
                <Mail className="size-3 text-blue-600" />
              );
            headerBadge = (
              <span className="py-0.2 inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/10 px-1.5 text-[10px] font-bold text-primary">
                Sent via {item.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}
              </span>
            );
          }

          return (
            <li key={item.id} className="relative pl-6">
              {/* Timeline marker icon */}
              <div
                className={`absolute top-1 -left-2.5 flex size-5 items-center justify-center rounded-full border bg-card shadow-xs ${
                  isNote
                    ? 'border-amber-300 dark:border-amber-700'
                    : isReply
                      ? 'border-primary/40'
                      : 'border-line'
                }`}
                aria-hidden="true"
              >
                {icon}
              </div>

              {/* Item Card */}
              <div
                className={`rounded-xl border p-3.5 shadow-2xs ${
                  isNote
                    ? 'border-amber-200/80 bg-amber-50/40 dark:border-amber-900/40 dark:bg-amber-950/20'
                    : isReply
                      ? 'border-line bg-muted'
                      : 'border-line bg-card'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {item.authorName || 'Guest'}
                    </span>
                    {item.authorRole && (
                      <span className="text-[10px] tracking-wider text-muted-foreground uppercase">
                        ({item.authorRole})
                      </span>
                    )}
                    {headerBadge}
                  </div>

                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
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

      {/* Add internal note form */}
      <Card className="mt-4 border-line bg-card p-3.5 shadow-xs">
        <form onSubmit={handleAddNote} className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Lock className="size-3 text-amber-600" />
              Add internal note
            </span>
            <span className="text-[11px] text-muted-foreground">
              Staff only
            </span>
          </div>

          <Textarea
            rows={2}
            placeholder="Record follow-up notes, special requirements, or phone call summaries..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            className="resize-none text-xs"
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={isSubmittingNote || !noteText.trim()}
              className="h-7 gap-1.5 px-3 text-xs"
            >
              {isSubmittingNote ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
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
        </form>
      </Card>
    </div>
  );
}
