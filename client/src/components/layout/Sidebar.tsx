import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { NavLink } from 'react-router';
import { useCompany } from '@/hooks/useCompany';
import { SECTIONS } from '@/layouts/sections';
import { cn } from '@/utils/cn';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const { data: company } = useCompany();
  // The icon rail applies on desktop only; the mobile drawer always shows labels.
  const rail = collapsed && !mobileOpen;

  return (
    <>
      <div
        className={cn('fixed inset-0 z-30 bg-black/40 lg:hidden', mobileOpen ? 'block' : 'hidden')}
        onClick={onCloseMobile}
        aria-hidden
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r print:hidden border-sidebar-line bg-sidebar text-sidebar-ink transition-[width,transform] duration-150',
          mobileOpen ? 'w-64 translate-x-0' : '-translate-x-full lg:translate-x-0',
          rail ? 'lg:w-16' : 'lg:w-60',
        )}
        aria-label="Primary"
      >
        <div className={cn('flex h-14 items-center gap-2.5 border-b border-sidebar-line', rail ? 'justify-center px-2' : 'px-4')}>
          <img src="/logo-mark.svg" alt="" className="size-8 shrink-0 rounded-full" />
          {!rail && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold text-white">{company?.name ?? 'Ember & Oak'}</p>
              <p className="truncate text-[11px] text-sidebar-muted">{company ? `${company.city}, ${company.state}` : 'Management'}</p>
            </div>
          )}
          <button type="button" onClick={onCloseMobile} className="rounded p-1 text-sidebar-muted hover:text-white lg:hidden" aria-label="Close navigation">
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <ul className="space-y-0.5">
            {SECTIONS.map(({ key, label, path, icon: Icon }) => (
              <li key={key}>
                <NavLink
                  to={path}
                  end={path === '/'}
                  onClick={onCloseMobile}
                  title={rail ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex h-9 items-center gap-3 rounded-md text-[13px] transition-colors',
                      rail ? 'justify-center px-0' : 'px-3',
                      isActive ? 'bg-sidebar-raised font-medium text-white' : 'text-sidebar-ink/80 hover:bg-sidebar-raised/60 hover:text-white',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" />}
                      <Icon className={cn('size-4 shrink-0', isActive ? 'text-accent' : 'text-sidebar-muted group-hover:text-sidebar-ink')} aria-hidden />
                      {rail ? <span className="sr-only">{label}</span> : <span className="truncate">{label}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden border-t border-sidebar-line p-2 lg:block">
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={cn('flex h-8 w-full items-center gap-2 rounded-md text-xs text-sidebar-muted hover:bg-sidebar-raised hover:text-white', rail ? 'justify-center' : 'px-3')}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!rail && 'Collapse'}
          </button>
        </div>
      </aside>
    </>
  );
}
