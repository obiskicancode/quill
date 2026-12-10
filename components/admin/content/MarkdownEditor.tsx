'use client';

import {
  AlertTriangle,
  Bold,
  Heading2,
  Heading3,
  HelpCircle,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table as TableIcon,
} from 'lucide-react';
import React, {
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';

import { RichText } from '@/components/content/RichText';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  parseMarkdownToRichBlocks,
  validateMarkdownSecurity,
} from '@/lib/content/markdown-sanitizer';

interface MarkdownEditorProps {
  inputRef?: React.Ref<HTMLTextAreaElement>;
  onBlur?: React.FocusEventHandler<HTMLTextAreaElement>;
  invalid?: boolean;
  describedBy?: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  minHeight?: string;
}

const INTERNAL_ROUTES = [
  { label: 'Home Page', href: '/' },
  { label: 'Rooms Explorer', href: '/rooms' },
  { label: 'Amenities & Facilities', href: '/amenities' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'About Us', href: '/about' },
  { label: 'Contact & Location', href: '/contact' },
  { label: 'Terms & Conditions', href: '/policies/terms' },
  { label: 'Privacy Policy', href: '/policies/privacy' },
  { label: 'Cancellation Policy', href: '/policies/cancellation-policy' },
  { label: 'House Rules', href: '/policies/house-rules' },
];

export function MarkdownEditor({
  inputRef,
  onBlur,
  invalid,
  describedBy,
  value,
  onChange,
  label = 'Content Body',
  placeholder = 'Write content in markdown...',
  minHeight = 'min-h-[360px]',
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>(
    'split',
  );
  useImperativeHandle<HTMLTextAreaElement | null, HTMLTextAreaElement | null>(
    inputRef,
    () => textareaRef.current,
  );

  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [linkHref, setLinkHref] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const editorId = useId();

  const security = useMemo(() => validateMarkdownSecurity(value), [value]);

  const richBlocks = useMemo(() => parseMarkdownToRichBlocks(value), [value]);

  function insertFormatting(prefix: string, suffix = '', defaultText = '') {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = value.substring(start, end) || defaultText;

    const replacement = `${prefix}${selected}${suffix}`;
    const nextValue =
      value.substring(0, start) + replacement + value.substring(end);

    onChange(nextValue);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + prefix.length,
        start + prefix.length + selected.length,
      );
    }, 0);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      insertFormatting('**', '**', 'bold text');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      insertFormatting('*', '*', 'italic text');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const selected = value.substring(
        textareaRef.current?.selectionStart || 0,
        textareaRef.current?.selectionEnd || 0,
      );
      setLinkText(selected || 'Link text');
      setShowLinkDialog(true);
    }
  }

  function handleInsertLink() {
    if (!linkHref.trim()) return;
    const labelToInsert = linkText.trim() || 'Link';
    insertFormatting(`[${labelToInsert}](`, ')', linkHref.trim());
    setShowLinkDialog(false);
    setLinkText('');
    setLinkHref('');
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={editorId} className="text-small font-semibold">
          {label}
        </Label>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-md border border-line bg-muted p-0.5">
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => setViewMode('edit')}
              className={`rounded-control px-2.5 py-1 text-caption font-medium transition-colors ${
                viewMode === 'edit'
                  ? 'bg-card font-semibold text-brand-ink shadow-xs'
                  : 'text-muted-foreground hover:text-ink'
              }`}
            >
              Write
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => setViewMode('split')}
              className={`hidden rounded-control px-2.5 py-1 text-caption font-medium transition-colors md:inline-block ${
                viewMode === 'split'
                  ? 'bg-card font-semibold text-brand-ink shadow-xs'
                  : 'text-muted-foreground hover:text-ink'
              }`}
            >
              Side-by-side
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => setViewMode('preview')}
              className={`rounded-control px-2.5 py-1 text-caption font-medium transition-colors ${
                viewMode === 'preview'
                  ? 'bg-card font-semibold text-brand-ink shadow-xs'
                  : 'text-muted-foreground hover:text-ink'
              }`}
            >
              Preview
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowHelp(!showHelp)}
            className="h-8 px-2 text-caption text-muted-foreground hover:text-ink"
            aria-expanded={showHelp}
          >
            <HelpCircle className="mr-1 size-3.5" />
            Formatting help
          </Button>
        </div>
      </div>

      {!security.valid && (
        <Alert variant="destructive" size="sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">Security rule violation detected:</p>
            <ul className="list-disc space-y-0.5 pl-4">
              {security.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
            <p className="mt-1 text-destructive/80">
              Disallowed markup will be rejected on save. Please use standard
              markdown formatting instead.
            </p>
          </div>
        </Alert>
      )}

      {showHelp && (
        <Card className="space-y-2 rounded-card border-line bg-muted p-4 text-caption">
          <p className="font-semibold text-ink">Supported Markdown Syntax:</p>
          <div className="grid gap-2 text-muted-foreground sm:grid-cols-2 md:grid-cols-3">
            <div>
              <span className="font-mono text-ink">## Heading 2</span> &rarr;
              Section title
            </div>
            <div>
              <span className="font-mono text-ink">### Heading 3</span> &rarr;
              Subsection
            </div>
            <div>
              <span className="font-mono text-ink">**bold**</span> &rarr;{' '}
              <strong>bold</strong>
            </div>
            <div>
              <span className="font-mono text-ink">*italic*</span> &rarr;{' '}
              <em>italic</em>
            </div>
            <div>
              <span className="font-mono text-ink">- Item</span> &rarr; Bulleted
              list
            </div>
            <div>
              <span className="font-mono text-ink">1. Item</span> &rarr;
              Numbered list
            </div>
            <div>
              <span className="font-mono text-ink">[text](/route)</span> &rarr;
              Internal link
            </div>
            <div>
              <span className="font-mono text-ink">[text](https://)</span>{' '}
              &rarr; External link
            </div>
            <div>
              <span className="font-mono text-ink">| Head | Head |</span> &rarr;
              Data table
            </div>
          </div>
          <p className="border-t border-line pt-1 text-caption text-muted-foreground">
            Raw HTML scripts, iframes, inline event handlers (onclick, onerror),
            and data: image URLs are blocked for security.
          </p>
        </Card>
      )}

      <div className="overflow-hidden rounded-card border border-line bg-card shadow-xs">
        <div
          role="toolbar"
          aria-label="Markdown formatting toolbar"
          className="flex flex-wrap items-center gap-1 border-b border-line bg-muted p-1.5"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('## ', '', 'Heading 2')}
            title="Heading 2 (##)"
            aria-label="Heading 2"
            className="h-8 w-8 p-0"
          >
            <Heading2 className="size-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('### ', '', 'Heading 3')}
            title="Heading 3 (###)"
            aria-label="Heading 3"
            className="h-8 w-8 p-0"
          >
            <Heading3 className="size-4" />
          </Button>

          <div className="mx-0.5 h-4 w-px bg-line" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('**', '**', 'bold text')}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            className="h-8 w-8 p-0"
          >
            <Bold className="size-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('*', '*', 'italic text')}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            className="h-8 w-8 p-0"
          >
            <Italic className="size-4" />
          </Button>

          <div className="mx-0.5 h-4 w-px bg-line" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('- ', '', 'List item')}
            title="Bulleted list (-)"
            aria-label="Bulleted list"
            className="h-8 w-8 p-0"
          >
            <List className="size-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('1. ', '', 'First item')}
            title="Numbered list (1.)"
            aria-label="Numbered list"
            className="h-8 w-8 p-0"
          >
            <ListOrdered className="size-4" />
          </Button>

          <div className="mx-0.5 h-4 w-px bg-line" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const selected = value.substring(
                textareaRef.current?.selectionStart || 0,
                textareaRef.current?.selectionEnd || 0,
              );
              setLinkText(selected || 'Link text');
              setShowLinkDialog(true);
            }}
            title="Insert Link (Ctrl+K)"
            aria-label="Insert Link"
            className="h-8 w-8 p-0"
          >
            <LinkIcon className="size-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('> ', '', 'Quotation note')}
            title="Quote (>)"
            aria-label="Quote"
            className="h-8 w-8 p-0"
          >
            <Quote className="size-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              insertFormatting(
                '\n| Column 1 | Column 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |\n',
                '',
              )
            }
            title="Table"
            aria-label="Table"
            className="h-8 w-8 p-0"
          >
            <TableIcon className="size-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertFormatting('\n---\n', '')}
            title="Horizontal Divider (---)"
            aria-label="Horizontal Divider"
            className="h-8 w-8 p-0"
          >
            <Minus className="size-4" />
          </Button>
        </div>

        {showLinkDialog && (
          <div className="space-y-3 border-b border-line bg-muted p-3 text-caption">
            <div className="flex items-center justify-between font-semibold text-ink">
              <span>Insert Safe Link</span>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => setShowLinkDialog(false)}
                className="text-muted-foreground hover:text-ink"
              >
                Cancel
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <Label
                  htmlFor={`${editorId}-link-text`}
                  className="mb-1 block text-muted-foreground"
                >
                  Link Display Text
                </Label>
                <Input
                  type="text"
                  id={`${editorId}-link-text`}
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="e.g. Terms and Conditions"
                  className="w-full rounded-control border border-line bg-card px-2.5 py-1.5"
                />
              </div>
              <div>
                <Label
                  htmlFor={`${editorId}-link-href`}
                  className="mb-1 block text-muted-foreground"
                >
                  Destination URL or Internal Route
                </Label>
                <Input
                  type="text"
                  id={`${editorId}-link-href`}
                  value={linkHref}
                  onChange={(e) => setLinkHref(e.target.value)}
                  placeholder="e.g. /policies/terms or https://..."
                  className="w-full rounded-control border border-line bg-card px-2.5 py-1.5"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-muted-foreground">Quick pick:</span>
              {INTERNAL_ROUTES.slice(0, 6).map((route) => (
                <Button
                  variant="ghost"
                  size="sm"
                  key={route.href}
                  type="button"
                  onClick={() => {
                    setLinkHref(route.href);
                    if (!linkText) setLinkText(route.label);
                  }}
                  className="rounded-control border border-line bg-card px-2 py-0.5 text-caption text-muted-foreground hover:bg-muted hover:text-ink"
                >
                  {route.label}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                onClick={handleInsertLink}
                className="ml-auto h-7 bg-primary px-3 text-caption text-primary-foreground hover:bg-brand-hover"
              >
                Insert Link
              </Button>
            </div>
          </div>
        )}

        <div
          className={`grid ${
            viewMode === 'split'
              ? 'divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0'
              : 'grid-cols-1'
          }`}
        >
          {(viewMode === 'edit' || viewMode === 'split') && (
            <div className="p-3">
              <Textarea
                ref={textareaRef}
                aria-invalid={invalid || !security.valid}
                onBlur={onBlur}
                id={editorId}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                className={`w-full resize-y font-mono text-small leading-relaxed outline-none ${minHeight} bg-transparent placeholder:text-muted-foreground/60`}
                aria-describedby={
                  [describedBy, !security.valid ? 'security-error' : undefined]
                    .filter(Boolean)
                    .join(' ') || undefined
                }
              />
            </div>
          )}

          {(viewMode === 'preview' || viewMode === 'split') && (
            <div
              className={`bg-card/60 p-4 ${minHeight} overflow-y-auto`}
              aria-label="Live formatted preview"
            >
              <div className="mb-3 flex items-center justify-between border-b border-line pb-2 text-caption font-semibold tracking-wider text-muted-foreground uppercase">
                <span>Guest Preview (Matches Public Page)</span>
                <span>{richBlocks.length} block(s)</span>
              </div>
              {richBlocks.length === 0 ? (
                <p className="py-8 text-center text-small text-muted-foreground/60 italic">
                  Preview will appear here as you type...
                </p>
              ) : (
                <div className="prose prose-neutral max-w-none">
                  <RichText blocks={richBlocks} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
