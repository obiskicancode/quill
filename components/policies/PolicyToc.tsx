'use client';

import { useState } from 'react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useScrollSpy } from '@/hooks/use-scroll-spy';
import type { PolicyHeading } from '@/types/content.types';

/**
 * On-this-page table of contents. The current section is highlighted as the reader scrolls.
 * Collapsible on small screens, a labelled navigation list on larger ones.
 */
export function PolicyToc({ headings }: { headings: PolicyHeading[] }) {
  const active = useScrollSpy(headings.map((h) => h.id));
  const [open, setOpen] = useState<string[]>([]);

  if (headings.length === 0) return null;

  const list = (
    <ul className="space-y-1">
      {headings.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            onClick={() => setOpen([])}
            aria-current={active === h.id ? 'true' : undefined}
            className={`block min-h-11 py-1.5 text-small underline-offset-4 transition-colors hover:underline ${
              h.level === 3 ? 'pl-4' : ''
            } ${active === h.id ? 'font-semibold text-ink' : 'text-muted-foreground'}`}
          >
            {h.text}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <nav aria-label="On this page" className="print:hidden">
      <Accordion
        value={open}
        onValueChange={setOpen}
        className="rounded-card border border-line bg-card p-4 md:hidden"
      >
        <AccordionItem value="contents">
          <AccordionTrigger className="min-h-11 font-semibold">
            On this page
          </AccordionTrigger>
          <AccordionContent>{list}</AccordionContent>
        </AccordionItem>
      </Accordion>
      <div className="hidden md:block">
        <p className="mb-3 font-semibold">On this page</p>
        {list}
      </div>
    </nav>
  );
}
