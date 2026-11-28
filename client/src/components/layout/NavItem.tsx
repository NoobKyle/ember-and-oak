import { NavLink } from 'react-router';
import type { NavItemConfig } from '@/types';
import { cn } from '@/utils/cn';

const base = 'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors';

export function NavItem({ item, onNavigate }: { item: NavItemConfig; onNavigate?: () => void }) {
  const { label, icon: Icon, to } = item;

  if (!to) {
    return (
      <span className={cn(base, 'cursor-default text-espresso-300')} aria-disabled="true">
        <Icon className="size-4" aria-hidden />
        <span className="flex-1">{label}</span>
        <span className="rounded bg-espresso-700 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-espresso-200">
          Soon
        </span>
      </span>
    );
  }

  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          base,
          isActive
            ? 'bg-espresso-700 font-medium text-white'
            : 'text-espresso-100 hover:bg-espresso-700/60 hover:text-white',
        )
      }
    >
      <Icon className="size-4" aria-hidden />
      <span>{label}</span>
    </NavLink>
  );
}
