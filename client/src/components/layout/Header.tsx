import { CalendarCheck, Menu, Settings } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useCurrentUser } from '@/hooks/useNavigationData';
import { sectionForPath } from '@/layouts/sections';
import { formatDay, formatToday } from '@/utils/format';
import { GlobalSearch } from './GlobalSearch';
import { NotificationsMenu } from './NotificationsMenu';
import { UserMenu } from './UserMenu';

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const { pathname } = useLocation();
  const section = sectionForPath(pathname);
  const { data: user } = useCurrentUser();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur print:hidden">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={onMenuClick} className="grid size-9 place-items-center rounded-md text-ink-muted hover:bg-surface-muted lg:hidden" aria-label="Open navigation">
          <Menu className="size-5" />
        </button>

        <div className="hidden min-w-0 shrink-0 leading-tight md:block">
          <p className="text-sm font-semibold text-ink">{section.label}</p>
          <p className="text-[11px] text-ink-muted">{formatToday()}</p>
        </div>

        <div className="flex min-w-0 flex-1 justify-center px-2">
          <GlobalSearch />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {user && (
            <span
              className="mr-1 hidden items-center gap-1.5 rounded-md border border-line bg-surface-muted px-2 py-1 text-[11px] font-medium text-ink-muted xl:inline-flex"
              title="Latest date with posted transactions"
            >
              <CalendarCheck className="size-3.5 text-good" aria-hidden />
              Books through {formatDay(user.businessDate)}
            </span>
          )}
          <NotificationsMenu />
          <Link to="/settings" className="grid size-9 place-items-center rounded-md text-ink-muted hover:bg-surface-muted hover:text-ink" aria-label="Company settings">
            <Settings className="size-4.5" />
          </Link>
          <div className="mx-1 h-6 w-px bg-line" aria-hidden />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
