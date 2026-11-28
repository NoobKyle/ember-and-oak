import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface CardProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, description, action, className, children }: CardProps) {
  return (
    <section className={cn('rounded-xl border border-espresso-100 bg-white shadow-sm', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-espresso-100 px-5 py-4">
          <div>
            {title && <h2 className="text-sm font-semibold text-espresso-900">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-espresso-500">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}
