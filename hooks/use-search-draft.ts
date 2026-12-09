'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/** An uncommitted input buffer; navigation invalidates it before it can overwrite the URL. */
export function useSearchDraft(
  value: string,
  onCommit: (value: string) => void,
  delay = 300,
) {
  const navigation = useSearchParams();
  const [draft, setDraft] = useState<{
    navigation: typeof navigation;
    value: string;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = draft?.navigation === navigation ? draft.value : value;
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [navigation],
  );

  function setText(next: string) {
    if (timer.current) clearTimeout(timer.current);
    const sourceLocation = window.location.href;
    setDraft({ navigation, value: next });
    timer.current = setTimeout(() => {
      if (window.location.href === sourceLocation && next.trim() !== value)
        onCommit(next.trim());
    }, delay);
  }
  return [text, setText] as const;
}
