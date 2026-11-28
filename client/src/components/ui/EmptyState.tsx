import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  message?: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-espresso-50 p-3 text-espresso-400">
        <Icon className="size-6" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold text-espresso-900">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm text-espresso-500">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
