import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-x-5 gap-y-3 border-b border-line pb-4 md:flex-row md:flex-wrap md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-h2 font-semibold tracking-tight wrap-break-word">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-small text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 [&_a]:min-h-11 [&_a]:text-small [&_button]:min-h-11 [&_button]:text-small">
          {actions}
        </div>
      )}
    </div>
  );
}
