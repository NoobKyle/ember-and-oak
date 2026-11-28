import { Building2, Truck, Users } from 'lucide-react';
import { Link } from 'react-router';
import { DepartmentList } from '@/components/company/DepartmentList';
import { ServiceStatusList } from '@/components/status/ServiceStatusList';
import { Card } from '@/components/ui/Card';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { PageHeader } from '@/components/ui/PageHeader';
import { Spinner } from '@/components/ui/Spinner';
import { StatTile } from '@/components/ui/StatTile';
import { useCompany, useDepartments } from '@/hooks/useCompany';
import { useHealth } from '@/hooks/useHealth';
import { formatAddress } from '@/utils/format';

export function DashboardPage() {
  const company = useCompany();
  const departments = useDepartments({ status: 'ACTIVE' });
  const health = useHealth();

  if (company.isPending) return <Spinner label="Loading company…" />;
  if (company.isError) return <ErrorMessage error={company.error} />;

  const { data } = company;

  return (
    <>
      <PageHeader title={data.name} subtitle={formatAddress(data)} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Active employees" value={data.counts.employees} icon={Users} />
        <StatTile label="Departments" value={data.counts.departments} icon={Building2} />
        <StatTile label="Active vendors" value={data.counts.vendors} icon={Truck} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Departments" description="Active teams and headcount">
          {departments.isPending && <Spinner />}
          {departments.isError && <ErrorMessage error={departments.error} />}
          {departments.data && <DepartmentList departments={departments.data} />}
        </Card>

        <Card
          title="System status"
          action={
            <Link to="/system" className="text-xs font-medium text-ember-600 hover:underline">
              Details
            </Link>
          }
        >
          {health.isPending && <Spinner />}
          {health.isError && <ErrorMessage error={health.error} />}
          {health.data && <ServiceStatusList health={health.data} />}
        </Card>
      </div>
    </>
  );
}
