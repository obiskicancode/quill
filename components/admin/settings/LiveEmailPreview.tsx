'use client';

import { Eye, Monitor, Smartphone, Text } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

interface LiveEmailPreviewProps {
  subject?: string | null;
  body: string;
  sampleVariables: Record<string, string>;
}

export function LiveEmailPreview({
  subject,
  body,
  sampleVariables,
}: LiveEmailPreviewProps) {
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile' | 'plain'>(
    'desktop',
  );

  // Replace placeholders with sample data
  function resolve(text: string): string {
    return text.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key) => {
      return sampleVariables[key] !== undefined
        ? sampleVariables[key]
        : `[${key}]`;
    });
  }

  const resolvedSubject = subject ? resolve(subject) : '';
  const resolvedBody = resolve(body);

  return (
    <div className="flex flex-col overflow-hidden rounded-card border border-line bg-card shadow-xs">
      {/* View Switcher Header */}
      <div className="flex items-center justify-between border-b border-line bg-paper/50 px-4 py-3">
        <div className="flex items-center gap-2">
          <Eye className="size-4 text-muted-foreground" aria-hidden />
          <span className="text-small font-semibold">Live Email Preview</span>
          <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700">
            Fake Sample Data
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'desktop' ? 'primary' : 'ghost'}
            onClick={() => setViewMode('desktop')}
            className="size-8 p-0"
            aria-label="Desktop preview width"
          >
            <Monitor className="size-4" />
          </Button>

          <Button
            type="button"
            size="sm"
            variant={viewMode === 'mobile' ? 'primary' : 'ghost'}
            onClick={() => setViewMode('mobile')}
            className="size-8 p-0"
            aria-label="Mobile preview width"
          >
            <Smartphone className="size-4" />
          </Button>

          <Button
            type="button"
            size="sm"
            variant={viewMode === 'plain' ? 'primary' : 'ghost'}
            onClick={() => setViewMode('plain')}
            className="size-8 p-0"
            aria-label="Plain text preview mode"
          >
            <Text className="size-4" />
          </Button>
        </div>
      </div>

      {/* Preview Area */}
      <div className="flex min-h-105 justify-center overflow-x-auto bg-ink/5 p-4 sm:p-6">
        {viewMode === 'plain' ? (
          <div className="w-full max-w-xl rounded-control border border-line bg-paper p-4 font-mono text-xs whitespace-pre-wrap">
            {resolvedSubject && (
              <div className="mb-2 border-b border-line pb-2 font-bold">
                Subject: {resolvedSubject}
              </div>
            )}
            {resolvedBody}
          </div>
        ) : (
          <div
            className={`overflow-hidden rounded-card border border-line bg-paper shadow-md transition-all ${
              viewMode === 'mobile' ? 'w-85' : 'w-full max-w-xl'
            }`}
          >
            {/* Branded Email Header */}
            <div className="border-b-2 border-primary bg-paper px-6 py-4">
              <span className="font-display text-sm font-bold tracking-wide text-primary">
                DELA HOTEL & APARTMENTS
              </span>
            </div>

            {/* Subject */}
            {resolvedSubject && (
              <div className="border-b border-line bg-ink/5 px-6 py-3 text-small font-semibold">
                {resolvedSubject}
              </div>
            )}

            {/* Body */}
            <div className="p-6 text-small leading-relaxed whitespace-pre-wrap text-ink">
              {resolvedBody}
            </div>

            {/* Branded Email Footer */}
            <div className="border-t border-line bg-ink/5 p-4 text-center text-xs text-muted-foreground">
              Plot 14 Victoria Island, Lagos, Nigeria • +234 1 234 5678
              <br />
              This is an automated preview with test data.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
