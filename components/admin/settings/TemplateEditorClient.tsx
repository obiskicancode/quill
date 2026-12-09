'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, Code2, RotateCcw, Send } from 'lucide-react';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { ServiceError } from '@/app/api/services/base.service';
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
import {
  useResetNotificationTemplate,
  useSaveNotificationTemplate,
  useTestNotificationTemplate,
} from '@/hooks/services/admin/use-settings';
import { notificationTemplateFormSchema } from '@/schemas/settings-admin.schema';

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
  const saveNotificationTemplateMutation = useSaveNotificationTemplate();
  const testNotificationTemplateMutation = useTestNotificationTemplate();

  const schema = notificationTemplateFormSchema(
    template.requiredPlaceholders,
    template.channel === 'email',
  );
  const form = useForm<
    z.input<typeof schema>,
    unknown,
    z.output<typeof schema>
  >({
    resolver: zodResolver(schema),
    defaultValues: {
      subject: template.currentSubject || template.defaultSubject || '',
      body: template.currentBody || template.defaultBody,
      isActive: template.isActive,
    },
  });
  const resetNotificationTemplateMutation = useResetNotificationTemplate();
  const router = useRouter();
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const subject = useWatch({ control: form.control, name: 'subject' }) ?? '';
  const setSubject = (value: z.input<typeof schema>['subject']) =>
    form.setValue('subject', value, { shouldDirty: true });
  const body = useWatch({ control: form.control, name: 'body' }) ?? '';
  const setBody = (value: z.input<typeof schema>['body']) =>
    form.setValue('body', value, { shouldDirty: true });
  const isActive =
    useWatch({ control: form.control, name: 'isActive' }) ?? true;
  const setIsActive = (value: z.input<typeof schema>['isActive']) =>
    form.setValue('isActive', value, { shouldDirty: true });
  const isSaving =
    form.formState.isSubmitting || saveNotificationTemplateMutation.isPending;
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

  async function submitTemplate(values: z.output<typeof schema>) {
    setValidationError(null);
    try {
      await saveNotificationTemplateMutation.mutateAsync([
        template.key,
        template.channel,
        { ...values, subject: isEmail ? values.subject : null },
      ]);

      toast.add({
        title: 'Template saved',
        description: 'Changes will apply to future messages.',
        type: 'success',
      });
      router.refresh();
    } catch (error) {
      toast.add({
        title: 'Error',
        description:
          error instanceof ServiceError
            ? error.message
            : 'Could not connect to server.',
        type: 'error',
      });
    }
  }

  const handleSave = form.handleSubmit(submitTemplate);

  async function handleSendTest() {
    setIsSendingTest(true);
    try {
      const res = await testNotificationTemplateMutation.mutateAsync([
        template.key,
        isEmail ? subject : null,
        body,
      ]);
      const data = res.data;

      toast.add({
        title: 'Test email sent',
        description:
          data.message ||
          `Sent to ${data.data?.recipient}. Recorded for go-live checklist.`,
        type: 'success',
      });
    } catch (error) {
      toast.add({
        title: 'Error',
        description:
          error instanceof ServiceError
            ? error.message
            : 'Failed to send test email.',
        type: 'error',
      });
    } finally {
      setIsSendingTest(false);
    }
  }

  async function handleResetToDefault() {
    setIsResetting(true);
    try {
      const res = await resetNotificationTemplateMutation.mutateAsync([
        template.key,
        template.channel,
      ]);
      const data = res.data;

      setSubject(data.data?.defaultSubject || '');
      setBody(data.data?.defaultBody || '');
      setResetDialogOpen(false);
      toast.add({
        title: 'Restored to default',
        description: data.message,
        type: 'success',
      });
      router.refresh();
    } catch (error) {
      toast.add({
        title: 'Error',
        description:
          error instanceof ServiceError
            ? error.message
            : 'Failed to reset template.',
        type: 'error',
      });
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSave} className="space-y-6">
      <fieldset disabled={isSaving} className="contents">
        <div className="flex flex-col flex-wrap gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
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
                  className={`rounded-full px-2 py-0.5 text-caption font-semibold ${
                    template.isCustomized
                      ? 'bg-primary/10 text-brand-ink'
                      : 'bg-ink/10 text-muted-foreground'
                  }`}
                >
                  {template.isCustomized ? 'Customised' : 'Default'}
                </span>
              </div>
              <p className="text-small text-muted-foreground">
                Key:{' '}
                <span className="font-mono text-caption">{template.key}</span> •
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
              type="submit"
              loading={isSaving}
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

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-card border border-line bg-card p-4 shadow-xs">
              <div>
                <Label
                  htmlFor="activeSwitch"
                  className="text-small font-semibold"
                >
                  Enable Notification
                </Label>
                <p className="text-caption text-muted-foreground">
                  {template.isMandatory
                    ? 'Mandatory transactional template. Cannot be disabled.'
                    : 'Turn off to suspend automatic delivery of this notification.'}
                </p>
              </div>
              <>
                <Controller
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <Switch
                      ref={field.ref}
                      onBlur={field.onBlur}
                      id="activeSwitch"
                      checked={isActive}
                      disabled={template.isMandatory}
                      onCheckedChange={setIsActive}
                    />
                  )}
                />
                {form.getFieldState('isActive', form.formState).error && (
                  <p
                    id="activeSwitch-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('isActive', form.formState).error
                        ?.message
                    }
                  </p>
                )}
              </>
            </div>

            {isEmail && (
              <div>
                <Label htmlFor="emailSubject" className="font-semibold">
                  Email Subject Line *
                </Label>
                <>
                  <Input
                    {...form.register('subject')}
                    aria-invalid={Boolean(
                      form.getFieldState('subject', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('subject', form.formState).error
                        ? 'emailSubject-validation-error'
                        : undefined
                    }
                    id="emailSubject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject line..."
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('subject', form.formState).error && (
                    <p
                      id="emailSubject-validation-error"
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
                <p className="mt-1 text-caption text-muted-foreground">
                  Must not contain line breaks. Placeholders like
                  &#123;&#123;reference&#125;&#125; are supported.
                </p>
              </div>
            )}

            <div className="space-y-2 rounded-card border border-line bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-caption font-semibold tracking-wider text-muted-foreground uppercase">
                  <Code2 className="size-4" /> Allowed Placeholders
                </span>
                <span className="text-caption text-muted-foreground">
                  Click to insert at cursor
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {template.allowedPlaceholders.map((ph) => {
                  const isRequired = template.requiredPlaceholders.includes(ph);
                  return (
                    <Button
                      variant="ghost"
                      size="sm"
                      key={ph}
                      type="button"
                      onClick={() => insertPlaceholder(ph)}
                      className={`rounded-control border px-2.5 py-1 font-mono text-caption transition-colors ${
                        isRequired
                          ? 'border-primary/40 bg-primary/10 font-semibold text-brand-ink hover:bg-primary/20'
                          : 'border-line bg-paper text-ink hover:bg-ink/5'
                      }`}
                    >
                      &#123;&#123;{ph}&#125;&#125; {isRequired && '*'}
                    </Button>
                  );
                })}
              </div>
              <p className="pt-1 text-caption text-muted-foreground">
                * Placeholders marked with an asterisk are required and must
                appear in the message.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="templateBody" className="font-semibold">
                  Message Body *
                </Label>
                <span
                  className={`text-caption ${body.length > 10000 ? 'font-bold text-destructive' : 'text-muted-foreground'}`}
                >
                  {body.length} / 10,000 chars
                </span>
              </div>
              <>
                <Textarea
                  {...form.register('body')}
                  aria-invalid={Boolean(
                    form.getFieldState('body', form.formState).error,
                  )}
                  aria-describedby={
                    form.getFieldState('body', form.formState).error
                      ? 'templateBody-validation-error'
                      : undefined
                  }
                  ref={(node) => {
                    bodyTextareaRef.current = node;
                    form.register('body').ref(node);
                  }}
                  id="templateBody"
                  rows={14}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="mt-1.5 font-mono text-small leading-relaxed"
                />
                {form.getFieldState('body', form.formState).error && (
                  <p
                    id="templateBody-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {form.getFieldState('body', form.formState).error?.message}
                  </p>
                )}
              </>
            </div>
          </div>

          <div>
            <LiveEmailPreview
              subject={isEmail ? subject : null}
              body={body}
              sampleVariables={template.sampleVariables}
            />
          </div>
        </div>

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
      </fieldset>
    </form>
  );
}
