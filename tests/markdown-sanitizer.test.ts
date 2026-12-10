import assert from 'node:assert';
import { describe, it } from 'node:test';

import {
  parseMarkdownToRichBlocks,
  richBlocksToMarkdown,
  validateMarkdownSecurity,
} from '@/lib/content/markdown-sanitizer';
import type { RichBlock } from '@/types/content.types';

describe('Markdown AST Sanitizer & Parser', () => {
  it('1. Rejects <script> tags with a specific error message', () => {
    const raw = '## Welcome\n<script>alert("pwned")</script>\nClean paragraph.';
    const result = validateMarkdownSecurity(raw);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('Script tags')));
  });

  it('2. Rejects inline JavaScript event handlers (onerror, onclick)', () => {
    const raw =
      'Check this image: <img src="x" onerror="alert(1)" />.\n<button onclick="bad()">Click</button>';
    const result = validateMarkdownSecurity(raw);
    assert.strictEqual(result.valid, false);
    assert.ok(
      result.errors.some((e) => e.includes('Inline JavaScript event handlers')),
    );
  });

  it('3. Rejects javascript: pseudo-protocol links', () => {
    const raw = 'Visit our [special page](javascript:void(document.cookie)).';
    const result = validateMarkdownSecurity(raw);
    assert.strictEqual(result.valid, false);
    assert.ok(
      result.errors.some((e) => e.includes('JavaScript pseudo-protocol URLs')),
    );
  });

  it('4. Rejects embedded <iframe> tags', () => {
    const raw =
      'Our hotel video:\n<iframe src="https://evil.com/embed"></iframe>';
    const result = validateMarkdownSecurity(raw);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('Embedded iframes')));
  });

  it('5. Rejects data: image URLs and data: links', () => {
    const raw =
      'Photo: ![logo](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAE...)';
    const result = validateMarkdownSecurity(raw);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('data:')));
  });

  it('6. Rejects raw inline style attributes', () => {
    const raw = '<p style="color: red; position: fixed;">Deceptive text</p>';
    const result = validateMarkdownSecurity(raw);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('inline styles')));
  });

  it('7. Correctly parses headings, lists, and tables into RichBlock[] array', () => {
    const md = `## Section Title
### Subsection Header
- First bullet item
- Second bullet item

1. First step
2. Second step

| Amenity | Availability |
| --- | --- |
| Swimming Pool | 7 AM - 10 PM |
| Wi-Fi | 24/7 |

Welcome to Quill Apartments. Visit our [Rooms](/rooms) page or [Google](https://google.com).`;

    const blocks = parseMarkdownToRichBlocks(md);

    assert.strictEqual(blocks.length, 6);
    assert.strictEqual(blocks[0].type, 'h2');
    assert.strictEqual(blocks[0].text, 'Section Title');

    assert.strictEqual(blocks[1].type, 'h3');
    assert.strictEqual(blocks[1].text, 'Subsection Header');

    assert.strictEqual(blocks[2].type, 'ul');
    if (blocks[2].type === 'ul') {
      assert.strictEqual(blocks[2].items.length, 2);
      assert.strictEqual(blocks[2].items[0], 'First bullet item');
    }

    assert.strictEqual(blocks[3].type, 'ol');
    if (blocks[3].type === 'ol') {
      assert.strictEqual(blocks[3].items.length, 2);
      assert.strictEqual(blocks[3].items[0], 'First step');
    }

    assert.strictEqual(blocks[4].type, 'table');
    if (blocks[4].type === 'table') {
      assert.deepStrictEqual(blocks[4].head, ['Amenity', 'Availability']);
      assert.strictEqual(blocks[4].rows.length, 2);
      assert.deepStrictEqual(blocks[4].rows[0], [
        'Swimming Pool',
        '7 AM - 10 PM',
      ]);
    }

    assert.strictEqual(blocks[5].type, 'p');
    if (blocks[5].type === 'p') {
      assert.ok(blocks[5].links && blocks[5].links.length === 2);
      assert.strictEqual(blocks[5].links[0].label, 'Rooms');
      assert.strictEqual(blocks[5].links[0].href, '/rooms');
      assert.strictEqual(blocks[5].links[1].label, 'Google');
      assert.strictEqual(blocks[5].links[1].href, 'https://google.com');
    }
  });

  it('8. Reverse converts RichBlock[] back to markdown string', () => {
    const sampleBlocks: RichBlock[] = [
      { type: 'h2', text: 'Overview' },
      {
        type: 'p',
        text: 'Review our Terms and Conditions for booking.',
        links: [{ label: 'Terms and Conditions', href: '/policies/terms' }],
      },
      { type: 'ul', items: ['24/7 Power', 'Free parking'] },
      {
        type: 'table',
        head: ['Room', 'Rate'],
        rows: [['Deluxe', '₦50,000']],
      },
    ];

    const markdown = richBlocksToMarkdown(sampleBlocks);
    assert.ok(markdown.includes('## Overview'));
    assert.ok(markdown.includes('[Terms and Conditions](/policies/terms)'));
    assert.ok(markdown.includes('- 24/7 Power'));
    assert.ok(markdown.includes('| Room | Rate |'));
  });
});

describe('Markdown parser regressions', () => {
  it('always consumes unsupported headings, hash-prefixed text and single-row tables', () => {
    assert.deepStrictEqual(
      parseMarkdownToRichBlocks(
        '# Heading\n##### Deep\n\n#hashtag\n\n| Standalone |',
      ),
      [
        { type: 'h2', text: 'Heading' },
        { type: 'h3', text: 'Deep' },
        { type: 'p', text: '#hashtag' },
        { type: 'p', text: '| Standalone |' },
      ],
    );
  });

  it('rejects malicious markup consistently across repeated validation calls', () => {
    for (let index = 0; index < 10; index++) {
      assert.strictEqual(
        validateMarkdownSecurity('<script>alert(1)</script>').valid,
        false,
      );
    }
  });

  it('stores link labels as readable paragraph text and round-trips them once', () => {
    const blocks = parseMarkdownToRichBlocks('Visit [Rooms](/rooms).');
    assert.deepStrictEqual(blocks, [
      {
        type: 'p',
        text: 'Visit Rooms.',
        links: [{ label: 'Rooms', href: '/rooms' }],
      },
    ]);
    assert.strictEqual(richBlocksToMarkdown(blocks), 'Visit [Rooms](/rooms).');
  });
});
