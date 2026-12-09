'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';

import { patchQuery, type QueryPatch } from '@/lib/url-query';

export function useUrlQuery({
  refreshServer = false,
}: { refreshServer?: boolean } = {}) {
  const params = useSearchParams();
  const router = useRouter();
  const serverQuery = useRef(params.toString());
  useEffect(() => {
    const query = params.toString();
    if (serverQuery.current === query) return;
    serverQuery.current = query;
    // Refresh server-rendered links on edits and on Back/Forward navigation.
    if (refreshServer) router.refresh();
  }, [params, refreshServer, router]);
  const updateQuery = useCallback(
    (
      patch: QueryPatch | ((current: URLSearchParams) => QueryPatch),
      options: { history?: 'push' | 'replace' } = {},
    ) => {
      // Read the live URL so consecutive updates cannot overwrite one another.
      const current = new URLSearchParams(window.location.search);
      const next = patchQuery(
        current.toString(),
        typeof patch === 'function' ? patch(current) : patch,
      );
      if (next.toString() === current.toString()) return;
      const query = next.toString();
      const href = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      // Next's native History integration updates useSearchParams without a server navigation.
      window.history[
        options.history === 'replace' ? 'replaceState' : 'pushState'
      ](null, '', href);
    },
    [],
  );
  return { params, updateQuery };
}
