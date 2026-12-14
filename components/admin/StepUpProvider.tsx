'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { StepUpDialog } from '@/components/admin/StepUpDialog';
import { runWithStepUp } from '@/lib/forms/step-up';

const StepUpContext = createContext<(() => Promise<boolean>) | null>(null);

export function StepUpProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pending = useRef<((verified: boolean) => void) | null>(null);

  useEffect(
    () => () => {
      pending.current?.(false);
      pending.current = null;
    },
    [],
  );

  function verify() {
    if (pending.current) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      setOpen(true);
    });
  }

  function finish(verified: boolean) {
    const resolve = pending.current;
    pending.current = null;
    setOpen(false);
    resolve?.(verified);
  }

  return (
    <StepUpContext.Provider value={verify}>
      {children}
      {open && (
        <StepUpDialog
          onClose={() => finish(false)}
          onSuccess={() => finish(true)}
        />
      )}
    </StepUpContext.Provider>
  );
}

export function useAdminStepUp() {
  const verify = useContext(StepUpContext);
  if (!verify)
    throw new Error('Admin step-up verification requires StepUpProvider.');
  return <T,>(action: () => Promise<T>, verifyFirst?: boolean) =>
    runWithStepUp(action, verify, verifyFirst);
}
