import { RefreshCw } from 'lucide-react';
import { ServiceStatusList } from '@/components/status/ServiceStatusList';
import { Card } from '@/components/ui/Card';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { PageHeader } from '@/components/ui/PageHeader';
import { Spinner } from '@/components/ui/Spinner';
import { useHealth } from '@/hooks/useHealth';
import { formatDateTime, formatDuration } from '@/utils/format';

export function SystemStatusPage() {
  const { data, error, isPending, isFetching, refetch } = useHealth();

  return (
    <>
      <PageHeader
        title="System status"
        subtitle="API and database health. Refreshes every 30 seconds."
        actions={
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 rounded-lg border border-espresso-200 bg-white px-3 py-1.5 text-sm font-medium text-espresso-700 shadow-sm hover:bg-espresso-50 disabled:opacity-60"
          >
            <RefreshCw className={isFetching ? 'size-4 animate-spin' : 'size-4'} aria-hidden />
            Refresh
          </button>
        }
      />

      {isPending && <Spinner />}
      {error && <ErrorMessage error={error} />}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Services">
            <ServiceStatusList health={data} />
          </Card>
          <Card title="Runtime">
            <dl className="grid grid-cols-2 gap-y-3 text-sm">
              <dt className="text-espresso-500">Overall</dt>
              <dd className="font-medium capitalize">{data.status}</dd>
              <dt className="text-espresso-500">Uptime</dt>
              <dd className="font-medium tabular-nums">{formatDuration(data.uptimeSeconds)}</dd>
              <dt className="text-espresso-500">Last checked</dt>
              <dd className="font-medium">{formatDateTime(data.timestamp)}</dd>
            </dl>
          </Card>
        </div>
      )}
    </>
  );
}
