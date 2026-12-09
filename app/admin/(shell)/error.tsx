'use client';

import { useEffect } from 'react';

import { AdminError } from '@/components/admin/AdminStates';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button, ButtonLink } from '@/components/ui/button';
import { reportClientError } from '@/lib/client-logger';

export default function AdminErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, 'admin');
  }, [error]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="This page could not be loaded"
        description="Nothing was saved or changed. Retry, or go back to the dashboard and open the record again."
      />
      <AdminError
        message={error.message || 'Unexpected server error'}
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={reset}>
              Try again
            </Button>
            <ButtonLink href="/admin" variant="secondary">
              Back to dashboard
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}
