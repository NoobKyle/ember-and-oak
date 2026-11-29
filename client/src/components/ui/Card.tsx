import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface CardProps {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Remove body padding (tables and lists that run edge to edge). */
  flush?: boolean;
  children: ReactNode;
}

export function Card({ title, description, action, className, bodyClassName, flush, children }: CardProps) {
  return (
    <section className={cn('flex flex-col rounded-lg border border-line bg-surface', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={cn('flex-1', !flush && 'px-4 py-3', bodyClassName)}>{children}</div>
    </section>
  );
}
