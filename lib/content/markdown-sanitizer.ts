import { ERROR_MESSAGES } from '@/constants/error-messages';
import type { MarkdownValidationResult } from '@/types/content-admin.types';
import type { RichBlock, RichLink } from '@/types/content.types';

export type { MarkdownValidationResult } from '@/types/content-admin.types';

const DISALLOWED_PATTERNS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
    message: ERROR_MESSAGES.SCRIPT_TAGS_SCRIPT_ARE_NOT_PERMITTED,
  },
  {
    pattern: /<script[\s\S]*?>/gi,
    message: ERROR_MESSAGES.SCRIPT_TAGS_SCRIPT_ARE_NOT_PERMITTED,
  },
  {
    pattern: /<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi,
    message: ERROR_MESSAGES.EMBEDDED_IFRAMES_IFRAME_ARE_NOT_PERMITTED,
  },
  {
    pattern: /<iframe[\s\S]*?>/gi,
    message: ERROR_MESSAGES.EMBEDDED_IFRAMES_IFRAME_ARE_NOT_PERMITTED,
  },
  {
    pattern: /on\w+\s*=/gi,
    message:
      ERROR_MESSAGES.INLINE_JAVASCRIPT_EVENT_HANDLERS_E_G_ONERROR_ONCLICK_ARE_NOT_PERMITTED,
  },
  {
    pattern: /javascript\s*:/gi,
    message:
      ERROR_MESSAGES.JAVASCRIPT_PSEUDO_PROTOCOL_URLS_JAVASCRIPT_ARE_NOT_PERMITTED,
  },
  {
    pattern: /data\s*:\s*image\//gi,
    message:
      ERROR_MESSAGES.EMBEDDED_DATA_URL_IMAGES_ARE_NOT_PERMITTED_IN_CONTENT_TEXT,
  },
  {
    pattern: /data\s*:/gi,
    message: ERROR_MESSAGES.DATA_PSEUDO_PROTOCOL_URLS_DATA_ARE_NOT_PERMITTED,
  },
  {
    pattern: /style\s*=\s*["'][^"']*["']/gi,
    message: ERROR_MESSAGES.RAW_INLINE_STYLES_STYLE_ARE_NOT_PERMITTED,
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

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  cleaned = cleaned.replace(/<script[\s\S]*?>/gi, '');
  cleaned = cleaned.replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '');
  cleaned = cleaned.replace(/<iframe[\s\S]*?>/gi, '');

  cleaned = cleaned.replace(/on\w+\s*=\s*(['"]).*?\1/gi, '');
  cleaned = cleaned.replace(/on\w+\s*=\s*[^>\s]+/gi, '');

  cleaned = cleaned.replace(/\[([^\]]+)\]\(javascript:[^)]*\)/gi, '$1');
  cleaned = cleaned.replace(/\[([^\]]+)\]\(data:[^)]*\)/gi, '$1');
  cleaned = cleaned.replace(/!\[([^\]]*)\]\(data:[^)]*\)/gi, '');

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
