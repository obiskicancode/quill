'use client';

import { useState, type FormEvent } from 'react';

import { ServiceError } from '@/app/api/services/base.service';
import { settingsService } from '@/app/api/services/settings.service';
import { NotificationTestButton } from '@/components/admin/settings/NotificationTestButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { sameTemplateTags } from '@/lib/notifications/template-variables';
import type { DnsTemplate } from '@/lib/notifications/templates';

export function NotificationTemplateEditor({
  templateKey,
  initialTemplate,
  editable,
}: {
  templateKey: string;
  initialTemplate: DnsTemplate;
  editable: boolean;
}) {
  const [template, setTemplate] = useState(initialTemplate);
  const [subject, setSubject] = useState(initialTemplate.subject);
  const [body, setBody] = useState(initialTemplate.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const dirty = subject !== template.subject || body !== template.body;

  const variablesChanged =
    !sameTemplateTags(template.subject, subject) ||
    !sameTemplateTags(template.body, body);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || saving || stale || !dirty || variablesChanged) return;
    setSaving(true);
    setError('');
    try {
      const response = await settingsService.saveNotificationTemplate(
        templateKey,
        {
          subject,
          body,
          expectedId: template.id,
        },
      );
      const saved = response.data.data;
      if (!saved) throw new Error('DNS did not return the saved template.');
      setTemplate(saved);
      setSubject(saved.subject);
      setBody(saved.body);
      toast.add({ title: 'Template saved to DNS', type: 'success' });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Could not save the DNS template.',
      );
      setStale(error instanceof ServiceError && error.status === 409);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={save}>
      <p className="text-small text-muted-foreground">
        {template
          ? `DNS version ${template.version}`
          : 'No template in DNS yet'}
      </p>
      {!editable && (
        <p>
          Configure the server-side DNS management key to edit this template.
        </p>
      )}
      <fieldset className="space-y-4" disabled={saving}>
        <div className="space-y-2">
          <Label htmlFor="template-subject">Subject</Label>
          <Input
            id="template-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={255}
            readOnly={!editable}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="template-body">Email HTML</Label>
          <Textarea
            id="template-body"
            className="font-mono"
            rows={14}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={100_000}
            readOnly={!editable}
            required
          />
        </div>
        {editable && (
          <Button
            type="submit"
            loading={saving}
            disabled={
              stale ||
              !dirty ||
              variablesChanged ||
              !subject.trim() ||
              !body.trim()
            }
          >
            Save new version
          </Button>
        )}
      </fieldset>
      {variablesChanged && (
        <p role="alert" className="text-destructive">
          Keep the existing template variables unchanged in the subject and
          body.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <NotificationTestButton templateKey={templateKey} />
      {stale && (
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload from DNS
        </Button>
      )}
    </form>
  );
}
