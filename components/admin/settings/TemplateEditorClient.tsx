'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Code2, RotateCcw, Send } from 'lucide-react';
import { useRef, useState } from 'react';

import { apiClient } from '@/app/api/axiosInstance';
import { Button } from '@/components/ui/button';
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';

import { LiveEmailPreview } from './LiveEmailPreview';

interface TemplateEditorProps {
  template: {
    key: string;
    name: string;
    channel: 'email' | 'whatsapp' | 'sms';
    group: string;
    isMandatory: boolean;
    allowedPlaceholders: string[];
    requiredPlaceholders: string[];
    sampleVariables: Record<string, string>;
    defaultSubject?: string;
    defaultBody: string;
    currentSubject?: string;
    currentBody: string;
    isActive: boolean;
    isCustomized: boolean;
  };
}

export function TemplateEditorClient({ template }: TemplateEditorProps) {
  const router = useRouter();
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [subject, setSubject] = useState(
    template.currentSubject || template.defaultSubject || '',
  );
  const [body, setBody] = useState(
    template.currentBody || template.defaultBody,
  );
  const [isActive, setIsActive] = useState(template.isActive);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isEmail = template.channel === 'email';

  function insertPlaceholder(placeholder: string) {
    const textarea = bodyTextareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const token = `{{${placeholder}}}`;
    const nextBody = body.substring(0, start) + token + body.substring(end);
    setBody(nextBody);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  }

  async function handleSave() {
    setValidationError(null);

    // Client check for required placeholders
    for (const req of template.requiredPlaceholders) {
      if (
        !body.includes(`{{${req}}}`) &&
        (!isEmail || !subject.includes(`{{${req}}}`))
      ) {
        setValidationError(`Missing required placeholder {{${req}}}`);
        return;
      }
    }

    setIsSaving(true);
    try {
      const res = await apiClient(
        `/api/admin/notifications/templates/${template.key}/${template.channel}`.replace(
          /^\/api(?=\/)/,
          '',
        ),
        {
          method: 'PUT',
          data: {
            subject: isEmail ? subject : null,
            body,
            isActive,
          },
          validateStatus: () => true,
        },
      );

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        setValidationError(data.message || 'Failed to save template');
        toast.add({
          title: 'Validation error',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({
        title: 'Template saved',
        description: 'Changes will apply to future messages.',
        type: 'success',
      });
      router.refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Could not connect to server.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSendTest() {
    setIsSendingTest(true);
    try {
      const res = await apiClient(
        '/api/admin/notifications/templates/test-send'.replace(
          /^\/api(?=\/)/,
          '',
        ),
        {
          method: 'POST',
          data: {
            key: template.key,
            subject: isEmail ? subject : null,
            body,
          },
          validateStatus: () => true,
        },
      );

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Test send failed',
          description: data.message,
          type: 'error',
        });
        return;
      }

      toast.add({
        title: 'Test email sent',
        description:
          data.message ||
          `Sent to ${data.recipient}. Recorded for go-live checklist.`,
        type: 'success',
      });
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to send test email.',
        type: 'error',
      });
    } finally {
      setIsSendingTest(false);
    }
  }

  async function handleResetToDefault() {
    setIsResetting(true);
    try {
      const res = await apiClient(
        '/api/admin/notifications/templates/reset'.replace(/^\/api(?=\/)/, ''),
        {
          method: 'POST',
          data: { key: template.key, channel: template.channel },
          validateStatus: () => true,
        },
      );

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Reset failed',
          description: data.message,
          type: 'error',
        });
        return;
      }

      setSubject(data.defaultSubject || '');
      setBody(data.defaultBody);
      setResetDialogOpen(false);
      toast.add({
        title: 'Restored to default',
        description: data.message,
        type: 'success',
      });
      router.refresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to reset template.',
        type: 'error',
      });
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/settings/notifications"
            className="inline-flex size-9 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5"
            aria-label="Back to templates list"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-h3 font-bold">
                {template.name}
              </h1>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  template.isCustomized
                    ? 'bg-primary/10 text-primary'
                    : 'bg-ink/10 text-muted-foreground'
                }`}
              >
                {template.isCustomized ? 'Customised' : 'Default'}
              </span>
            </div>
            <p className="text-small text-muted-foreground">
              Key: <span className="font-mono text-xs">{template.key}</span> •
              Channel: {template.channel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEmail && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isSendingTest}
              onClick={handleSendTest}
              className="min-h-11"
            >
              <Send className="mr-1.5 size-4" /> Send test to my email
            </Button>
          )}

          {template.isCustomized && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setResetDialogOpen(true)}
              className="min-h-11"
            >
              <RotateCcw className="mr-1.5 size-4" /> Reset to default
            </Button>
          )}

          <Button
            type="button"
            loading={isSaving}
            onClick={handleSave}
            className="min-h-11 px-6 font-semibold"
          >
            Save Template
          </Button>
        </div>
      </div>

      {validationError && (
        <div className="flex items-center gap-2 rounded-card border border-destructive/30 bg-destructive/5 p-4 text-small text-destructive">
          <AlertCircle className="size-5 shrink-0" aria-hidden />
          <span>{validationError}</span>
        </div>
      )}

      {/* Editor & Preview Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Editor Column */}
        <div className="space-y-5">
          {/* Active Status Toggle */}
          <div className="flex items-center justify-between rounded-card border border-line bg-card p-4 shadow-xs">
            <div>
              <Label
                htmlFor="activeSwitch"
                className="text-small font-semibold"
              >
                Enable Notification
              </Label>
              <p className="text-xs text-muted-foreground">
                {template.isMandatory
                  ? 'Mandatory transactional template. Cannot be disabled.'
                  : 'Turn off to suspend automatic delivery of this notification.'}
              </p>
            </div>
            <Switch
              id="activeSwitch"
              checked={isActive}
              disabled={template.isMandatory}
              onCheckedChange={setIsActive}
            />
          </div>

          {/* Email Subject */}
          {isEmail && (
            <div>
              <Label htmlFor="emailSubject" className="font-semibold">
                Email Subject Line *
              </Label>
              <Input
                id="emailSubject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject line..."
                className="mt-1 min-h-11"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Must not contain line breaks. Placeholders like
                &#123;&#123;reference&#125;&#125; are supported.
              </p>
            </div>
          )}

          {/* Placeholders Toolbar */}
          <div className="space-y-2 rounded-card border border-line bg-card p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                <Code2 className="size-4" /> Allowed Placeholders
              </span>
              <span className="text-xs text-muted-foreground">
                Click to insert at cursor
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {template.allowedPlaceholders.map((ph) => {
                const isRequired = template.requiredPlaceholders.includes(ph);
                return (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => insertPlaceholder(ph)}
                    className={`rounded-control border px-2.5 py-1 font-mono text-xs transition-colors ${
                      isRequired
                        ? 'border-primary/40 bg-primary/10 font-semibold text-primary hover:bg-primary/20'
                        : 'border-line bg-paper text-ink hover:bg-ink/5'
                    }`}
                  >
                    &#123;&#123;{ph}&#125;&#125; {isRequired && '*'}
                  </button>
                );
              })}
            </div>
            <p className="pt-1 text-xs text-muted-foreground">
              * Placeholders marked with an asterisk are required and must
              appear in the message.
            </p>
          </div>

          {/* Body Textarea */}
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="templateBody" className="font-semibold">
                Message Body *
              </Label>
              <span
                className={`text-xs ${body.length > 10000 ? 'font-bold text-destructive' : 'text-muted-foreground'}`}
              >
                {body.length} / 10,000 chars
              </span>
            </div>
            <Textarea
              ref={bodyTextareaRef}
              id="templateBody"
              rows={14}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1.5 font-mono text-small leading-relaxed"
            />
          </div>
        </div>

        {/* Live Preview Column */}
        <div>
          <LiveEmailPreview
            subject={isEmail ? subject : null}
            body={body}
            sampleVariables={template.sampleVariables}
          />
        </div>
      </div>

      {/* Reset Confirmation Dialog */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset to Built-in Default?</DialogTitle>
            <DialogDescription>
              This will discard your custom modifications to &quot;
              {template.name}&quot; and restore the standard system template.
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setResetDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={isResetting}
              onClick={handleResetToDefault}
            >
              Reset to Default
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
