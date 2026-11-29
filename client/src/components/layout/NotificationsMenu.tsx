import { AlertTriangle, Bell, CheckCheck, ClipboardList, Info, OctagonAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ErrorMessage, Spinner } from '@/components/ui/Feedback';
import { useDismiss } from '@/hooks/useDismiss';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from '@/hooks/useNavigationData';
import type { NotificationItem } from '@/types';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';

const TYPE_ICONS: Record<string, { icon: typeof Info; className: string }> = {
  ALERT: { icon: OctagonAlert, className: 'text-critical' },
  WARNING: { icon: AlertTriangle, className: 'text-warning' },
  TASK: { icon: ClipboardList, className: 'text-info' },
  INFO: { icon: Info, className: 'text-ink-subtle' },
};

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  useDismiss(ref, open, () => setOpen(false));

  const unread = notifications.data?.unread ?? 0;

  const openItem = (n: NotificationItem) => {
    if (!n.read) markRead.mutate(n.id);
    if (n.link) {
      navigate(n.link);
      setOpen(false);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid size-9 place-items-center rounded-md text-ink-muted hover:bg-surface-muted hover:text-ink"
      >
        <Bell className="size-4.5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-white">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-[min(22rem,calc(100vw-2rem))] rounded-md border border-line bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={unread === 0 || markAll.isPending}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-strong hover:underline disabled:text-ink-subtle disabled:no-underline"
            >
              <CheckCheck className="size-3.5" aria-hidden /> Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.isPending ? (
              <Spinner className="p-3" />
            ) : notifications.isError ? (
              <ErrorMessage error={notifications.error} className="m-3" onRetry={() => notifications.refetch()} />
            ) : notifications.data.items.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">You’re all caught up.</p>
            ) : (
              <ul>
                {notifications.data.items.map((n) => {
                  const meta = TYPE_ICONS[n.type] ?? TYPE_ICONS.INFO!;
                  const Icon = meta.icon;
                  return (
                    <li key={n.id} className="border-b border-line last:border-0">
                      <button type="button" onClick={() => openItem(n)} className={cn('flex w-full gap-2.5 px-3 py-2.5 text-left hover:bg-surface-muted', !n.read && 'bg-accent-soft/40')}>
                        <Icon className={cn('mt-0.5 size-4 shrink-0', meta.className)} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-sm', n.read ? 'text-ink-muted' : 'font-medium text-ink')}>{n.title}</span>
                          <span className="mt-0.5 block text-xs text-ink-muted">{n.message}</span>
                          <span className="mt-1 block text-[11px] text-ink-subtle">{formatDay(n.createdAt)}</span>
                        </span>
                        {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
