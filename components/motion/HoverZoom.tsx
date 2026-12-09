import type { ReactNode } from 'react';

interface HoverZoomProps {
  children: ReactNode;
  className?: string;
  caption?: ReactNode;
  affordance?: ReactNode;
}

export function HoverZoom({
  children,
  className = '',
  caption,
  affordance,
}: HoverZoomProps) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div className="h-full w-full transition-transform duration-700 ease-out motion-safe:group-focus-within/media:scale-105 motion-safe:group-hover/media:scale-105 motion-reduce:transition-none">
        {children}
      </div>
      {caption && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end bg-linear-to-t from-ink/85 via-ink/35 to-transparent p-4 pt-12 opacity-0 transition-opacity duration-300 group-focus-within/media:opacity-100 group-hover/media:opacity-100">
          <span className="line-clamp-2 text-small font-medium text-white">
            {caption}
          </span>
        </div>
      )}
      {affordance && (
        <div className="pointer-events-none absolute top-3 right-3 z-10 text-white opacity-0 transition-opacity duration-300 group-focus-within/media:opacity-100 group-hover/media:opacity-100">
          {affordance}
        </div>
      )}
    </div>
  );
}
