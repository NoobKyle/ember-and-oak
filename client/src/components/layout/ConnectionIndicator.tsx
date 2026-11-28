import { useHealth } from '@/hooks/useHealth';
import { cn } from '@/utils/cn';

/** Small dot in the top bar reflecting API + database reachability. */
export function ConnectionIndicator() {
  const { data, isError, isPending } = useHealth();

  const state = isPending ? 'checking' : isError ? 'offline' : data.status === 'ok' ? 'online' : 'degraded';
  const styles = {
    checking: { dot: 'bg-espresso-300', label: 'Checking…' },
    online: { dot: 'bg-emerald-500', label: 'Connected' },
    degraded: { dot: 'bg-amber-500', label: 'Database unavailable' },
    offline: { dot: 'bg-red-500', label: 'API offline' },
  }[state];

  return (
    <span className="flex items-center gap-2 text-xs text-espresso-500">
      <span className={cn('size-2 rounded-full', styles.dot)} aria-hidden />
      {styles.label}
    </span>
  );
}
