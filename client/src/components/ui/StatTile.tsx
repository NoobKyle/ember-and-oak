import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface StatTileProps {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  hint?: ReactNode;
}

export function StatTile({ label, value, icon: Icon, hint }: StatTileProps) {
  return (
    <div className="rounded-xl border border-espresso-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-espresso-500">{label}</p>
        <Icon className="size-4 text-oak-500" aria-hidden />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-espresso-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-espresso-500">{hint}</p>}
    </div>
  );
}
