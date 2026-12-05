import type { MarkdownValidationResult } from '@/types/content-admin.types';
import type { RichBlock, RichLink } from '@/types/content.types';

export type { MarkdownValidationResult } from '@/types/content-admin.types';

const DISALLOWED_PATTERNS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
    message: 'Script tags (<script>) are not permitted.',
  },
  {
    pattern: /<script[\s\S]*?>/gi,
    message: 'Script tags (<script>) are not permitted.',
  },
  {
    pattern: /<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi,
    message: 'Embedded iframes (<iframe>) are not permitted.',
  },
  {
    pattern: /<iframe[\s\S]*?>/gi,
    message: 'Embedded iframes (<iframe>) are not permitted.',
  },
  {
    pattern: /on\w+\s*=/gi,
    message:
      'Inline JavaScript event handlers (e.g. onerror=, onclick=) are not permitted.',
  },
  {
    pattern: /javascript\s*:/gi,
    message: 'JavaScript pseudo-protocol URLs (javascript:) are not permitted.',
  },
  {
    pattern: /data\s*:\s*image\//gi,
    message: 'Embedded data: URL images are not permitted in content text.',
  },
  {
    pattern: /data\s*:/gi,
    message: 'Data pseudo-protocol URLs (data:) are not permitted.',
  },
  {
    pattern: /style\s*=\s*["'][^"']*["']/gi,
    message: 'Raw inline styles (style=...) are not permitted.',
  },
];

/**
 * Validates untrusted markdown input for disallowed elements and scripts.
 * Returns structured validation errors describing any prohibited markup.
 */
export function validateMarkdownSecurity(markdown: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  for (const { pattern, message } of DISALLOWED_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(markdown)) {
      if (!errors.includes(message)) {
        errors.push(message);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Strips disallowed tags and malicious URLs while preserving safe text.
 */
export function sanitizeMarkdownText(markdown: string): string {
  let cleaned = markdown;

  // Strip script and iframe tags
  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  cleaned = cleaned.replace(/<script[\s\S]*?>/gi, '');
  cleaned = cleaned.replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '');
  cleaned = cleaned.replace(/<iframe[\s\S]*?>/gi, '');

  // Strip event handlers
  cleaned = cleaned.replace(/on\w+\s*=\s*(['"]).*?\1/gi, '');
  cleaned = cleaned.replace(/on\w+\s*=\s*[^>\s]+/gi, '');

  // Neutralize javascript: and data: links
  cleaned = cleaned.replace(/\[([^\]]+)\]\(javascript:[^)]*\)/gi, '$1');
  cleaned = cleaned.replace(/\[([^\]]+)\]\(data:[^)]*\)/gi, '$1');
  cleaned = cleaned.replace(/!\[([^\]]*)\]\(data:[^)]*\)/gi, '');

  // Strip raw inline styles
  cleaned = cleaned.replace(/style\s*=\s*(['"]).*?\1/gi, '');

  return cleaned.trim();
}

/**
 * Parses markdown into structured RichBlock array suitable for public <RichText />.
 */
export function parseMarkdownToRichBlocks(markdown: string): RichBlock[] {
  const sanitized = sanitizeMarkdownText(markdown);
  if (!sanitized) return [];

  const lines = sanitized.split(/\r?\n/);
  const blocks: RichBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    // Skip empty lines
    if (!line) {
      i++;
      continue;
    }

    // Normalize all Markdown heading levels to the public renderer's hierarchy.
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({
        type: heading[1].length <= 2 ? 'h2' : 'h3',
        text: cleanInlineMarkdown(heading[2].trim()),
      });
      i++;
      continue;
    }

    // Unordered list: - item or * item
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(
          cleanInlineMarkdown(lines[i].trim().replace(/^[-*]\s+/, '')),
        );
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list: 1. item
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(
          cleanInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, '')),
        );
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Markdown table: starts with | ... |
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        // First row is header
        const head = tableLines[0]
          .split('|')
          .slice(1, -1)
          .map((col) => cleanInlineMarkdown(col.trim()));

        // Second row is separator (| --- | --- |)
        const rows: string[][] = [];
        for (let r = 2; r < tableLines.length; r++) {
          const cells = tableLines[r]
            .split('|')
            .slice(1, -1)
            .map((cell) => cleanInlineMarkdown(cell.trim()));
          rows.push(cells);
        }

        blocks.push({
          type: 'table',
          head,
          rows,
        });
        continue;
      }
      blocks.push({ type: 'p', text: cleanInlineMarkdown(line) });
      continue;
    }

    // Blockquote: > text
    if (line.startsWith('>')) {
      const quoteText = line.replace(/^>\s*/, '').trim();
      blocks.push({
        type: 'p',
        text: cleanInlineMarkdown(quoteText),
      });
      i++;
      continue;
    }

    // Regular paragraph (accumulate lines until blank line or block break)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,6}\s+.+$/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|'))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    const paraText = paraLines.join(' ');
    const { cleanText, links } = extractLinksAndCleanText(paraText);

    blocks.push({
      type: 'p',
      text: cleanText,
      ...(links.length > 0 ? { links } : {}),
    });
  }

  return blocks;
}

/**
 * Extracts [label](href) links and returns display text with links array.
 */
function extractLinksAndCleanText(text: string): {
  cleanText: string;
  links: RichLink[];
} {
  const links: RichLink[] = [];
  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;

  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(text)) !== null) {
    const label = match[1];
    const href = match[2].trim();

    // Only allow safe relative or https urls
    const isSafe =
      /^\/(?!\/)/.test(href) ||
      /^https?:\/\//i.test(href) ||
      /^mailto:/i.test(href) ||
      /^tel:/i.test(href);

    if (isSafe) {
      links.push({ label, href });
    }
  }

  // Remove markdown bold/italics markers for clean rendering
  const clean = text
    .replace(linkRegex, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1');

  return { cleanText: clean, links };
}

/**
 * Removes simple inline formatting symbols for block text.
 */
function cleanInlineMarkdown(str: string): string {
  return str
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

/**
 * Full parser and validator pipeline.
 */
export function processAndValidateMarkdown(
  markdown: string,
): MarkdownValidationResult {
  const security = validateMarkdownSecurity(markdown);
  const blocks = parseMarkdownToRichBlocks(markdown);

  return {
    valid: security.valid,
    errors: security.errors,
    blocks,
    sanitizedMarkdown: sanitizeMarkdownText(markdown),
  };
}

/**
 * Reverse converts RichBlock[] array to editable markdown string.
 */
export function richBlocksToMarkdown(blocks: RichBlock[]): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';

  const chunks: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case 'h2':
        chunks.push(`## ${block.text}`);
        break;
      case 'h3':
        chunks.push(`### ${block.text}`);
        break;
      case 'ul':
        chunks.push(block.items.map((it) => `- ${it}`).join('\n'));
        break;
      case 'ol':
        chunks.push(
          block.items.map((it, idx) => `${idx + 1}. ${it}`).join('\n'),
        );
        break;
      case 'table': {
        const headRow = `| ${block.head.join(' | ')} |`;
        const sepRow = `| ${block.head.map(() => '---').join(' | ')} |`;
        const bodyRows = block.rows
          .map((r) => `| ${r.join(' | ')} |`)
          .join('\n');
        chunks.push(`${headRow}\n${sepRow}\n${bodyRows}`);
        break;
      }
      case 'p': {
        let text = block.text;
        if (block.links && block.links.length > 0) {
          for (const link of block.links) {
            // Replace first occurrence of label with [label](href)
            if (text.includes(link.label)) {
              text = text.replace(link.label, `[${link.label}](${link.href})`);
            }
          }
        }
        chunks.push(text);
        break;
      }
    }
  }

  return chunks.join('\n\n');
}
