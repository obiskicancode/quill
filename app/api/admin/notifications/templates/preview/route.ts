import { guardAdminApi } from '@/lib/auth/guards';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import {
  getTemplateRegistryEntry,
  resolvePlaceholders,
  validateTemplateVariables,
} from '@/lib/notifications/registry';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: {
    key?: string;
    channel?: string;
    subject?: string;
    body?: string;
  } = {};
  try {
    body = await request.json();
  } catch {
    return apiFail(400, 'Invalid JSON input', undefined, { noCache: true });
  }

  const { key, subject, body: templateBody } = body;
  if (!key || !templateBody) {
    return apiFail(400, 'Template key and body are required', undefined, {
      noCache: true,
    });
  }

  const reg = getTemplateRegistryEntry(key);
  if (!reg) {
    return apiFail(404, `Template key "${key}" not found`, undefined, {
      noCache: true,
    });
  }

  const validation = validateTemplateVariables(key, templateBody, subject);
  const resolvedSubject = subject
    ? resolvePlaceholders(subject, reg.sampleVariables)
    : null;
  const resolvedBody = resolvePlaceholders(templateBody, reg.sampleVariables);

  // Render HTML preview using branded container
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background-color: #F8F9FA; margin: 0; padding: 24px; color: #1E293B; line-height: 1.6; }
          .card { max-width: 580px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
          .header { border-bottom: 2px solid #0D5C3A; padding-bottom: 16px; margin-bottom: 24px; }
          .logo { font-size: 20px; font-weight: bold; color: #0D5C3A; }
          .subject { font-size: 16px; font-weight: 600; color: #0F172A; margin-bottom: 16px; }
          .body { white-space: pre-wrap; font-size: 15px; color: #334155; }
          .footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; text-align: center; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <div class="logo">DELA HOTEL & APARTMENTS</div>
          </div>
          ${resolvedSubject ? `<div class="subject">${escapeHtml(resolvedSubject)}</div>` : ''}
          <div class="body">${formatEmailBodyHtml(resolvedBody)}</div>
          <div class="footer">
            Plot 14 Victoria Island, Lagos, Nigeria • +234 1 234 5678<br />
            This is an automated preview sent with sample data.
          </div>
        </div>
      </body>
    </html>
  `.trim();

  return apiOk(
    {
      resolvedSubject,
      resolvedBody,
      html,
      validation,
    },
    { noCache: true },
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatEmailBodyHtml(text: string): string {
  const escaped = escapeHtml(text);
  // Auto link https URLs
  const withLinks = escaped.replace(
    /(https:\/\/[^\s]+)/g,
    '<a href="$1" target="_blank" style="color: #0D5C3A; text-decoration: underline;">$1</a>',
  );
  return withLinks;
}
