import { Activity, Building2, ChevronDown, LogOut } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useDismiss } from '@/hooks/useDismiss';
import { useCurrentUser } from '@/hooks/useNavigationData';
import { humanize, initials } from '@/utils/format';

export function UserMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: user } = useCurrentUser();
  useDismiss(ref, open, () => setOpen(false));

  const name = user ? `${user.firstName} ${user.lastName}` : 'Loading…';
  const role = user ? user.jobTitle ?? humanize(user.role) : '';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md py-1 pl-1 pr-1.5 hover:bg-surface-muted"
      >
        <span className="grid size-7 place-items-center rounded-full bg-brown text-[11px] font-semibold text-white">
          {user ? initials(user.firstName, user.lastName) : ''}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-[13px] font-medium text-ink">{name}</span>
          <span className="block text-[11px] text-ink-muted">{role}</span>
        </span>
        <ChevronDown className="hidden size-3.5 text-ink-subtle md:block" aria-hidden />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-md border border-line bg-surface py-1 text-sm shadow-lg">
          <div className="border-b border-line px-3 py-2">
            <p className="font-medium text-ink">{name}</p>
            <p className="truncate text-xs text-ink-muted">{user?.email}</p>
          </div>
          <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-1.5 text-ink hover:bg-surface-muted">
            <Building2 className="size-4 text-ink-subtle" aria-hidden /> Company settings
          </Link>
          <Link to="/settings/system" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-1.5 text-ink hover:bg-surface-muted">
            <Activity className="size-4 text-ink-subtle" aria-hidden /> System status
          </Link>
          <button type="button" disabled className="flex w-full cursor-not-allowed items-center gap-2 px-3 py-1.5 text-ink-subtle" title="Sign-in arrives with user authentication">
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
