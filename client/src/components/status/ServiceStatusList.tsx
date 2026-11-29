import { Badge } from '@/components/ui/Badge';
import type { HealthResponse } from '@/types';

/** Presentational list of service statuses from a health response. */
export function ServiceStatusList({ health }: { health: HealthResponse }) {
  const rows = [
    { name: 'API server', up: true, detail: `v${health.version} · ${health.environment}` },
    {
      name: 'SQLite database',
      up: health.database.status === 'up',
      detail: health.database.latencyMs !== null ? `${health.database.latencyMs} ms` : 'unreachable',
    },
  ];

  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.name} className="flex items-center justify-between py-2.5 text-sm">
          <div>
            <p className="font-medium text-ink">{row.name}</p>
            <p className="text-xs text-ink-muted">{row.detail}</p>
          </div>
          <Badge tone={row.up ? 'good' : 'critical'}>{row.up ? 'Operational' : 'Down'}</Badge>
        </li>
      ))}
    </ul>
  );
}
