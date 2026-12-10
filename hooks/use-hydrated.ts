'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const client = () => true;
const server = () => false;

/** Prevent native submission before React has attached the form's handlers. */
export function useHydrated() {
  return useSyncExternalStore(subscribe, client, server);
}
