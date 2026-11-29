import { Search, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useDepartments } from '@/hooks/useCompany';
import { useEmployees } from '@/hooks/useHr';
import { useDebouncedValue } from '@/hooks/useNavigationData';
import { formatDay } from '@/utils/format';
import { EmployeeLink, employmentLabel, Initials } from '../components/common';

export function DirectoryPage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 200);
  const status = params.get('status') ?? '';
  const departmentId = params.get('department') ?? '';
  const employmentType = params.get('type') ?? '';
  const employees = useEmployees({ q: q || undefined, status: status || undefined, departmentId: departmentId || undefined, employmentType: employmentType || undefined });
  const departments = useDepartments({});
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Employee directory" subtitle="Everyone on the team, past and present"
        actions={<ButtonLink to="/employees/new" variant="primary" icon={<UserPlus className="size-4" />}>Add employee</ButtonLink>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-subtle" aria-hidden />
            <TextInput aria-label="Search employees" placeholder="Name, ID, title or email" value={text} onChange={(e) => setText(e.target.value)} className="pl-8" />
          </div>
          <SelectInput aria-label="Status" className="w-auto" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All statuses</option>
            {['ACTIVE', 'ONBOARDING', 'ON_LEAVE', 'TERMINATED'].map((s) => <option key={s} value={s}>{s === 'ON_LEAVE' ? 'On leave' : s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
          </SelectInput>
          <SelectInput aria-label="Department" className="w-auto" value={departmentId} onChange={(e) => set('department', e.target.value)}>
            <option value="">All departments</option>
            {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </SelectInput>
          <SelectInput aria-label="Employment type" className="w-auto" value={employmentType} onChange={(e) => set('type', e.target.value)}>
            <option value="">All types</option>
            {['FULL_TIME', 'PART_TIME', 'SEASONAL'].map((t) => <option key={t} value={t}>{employmentLabel(t)}</option>)}
          </SelectInput>
          <LearnTip topic="classifications" />
        </div>
        <QueryState query={employees} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Users} compact title="No one matches" />}>
          {(rows) => (
            <DataTable caption="Employees" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Employee', cell: (r) => (
                <span className="flex items-center gap-2.5">
                  <Initials name={r.name} className="size-8 text-[11px]" />
                  <span><EmployeeLink id={r.id} name={r.name} /><span className="block text-xs text-ink-muted tabular">{r.employeeNumber}</span></span>
                </span>
              ) },
              { key: 't', header: 'Title', cell: (r) => <span><span className="block text-ink">{r.jobTitle}</span><span className="block text-xs text-ink-muted">{r.department?.name ?? '—'}</span></span> },
              { key: 'e', header: 'Type', cell: (r) => <span className="text-ink-muted">{employmentLabel(r.employmentType)} · {r.flsaStatus === 'EXEMPT' ? 'Exempt' : 'Non-exempt'}</span> },
              { key: 'p', header: 'Pay', numeric: true, cell: (r) => (r.payType === 'OWNER_DRAW' ? <span className="text-ink-subtle">Owner</span> : <span><Money cents={r.payRateCents} decimals={r.payType === 'HOURLY'} />{r.payType === 'HOURLY' ? '/hr' : '/yr'}</span>) },
              { key: 'm', header: 'Manager', cell: (r) => <span className="text-ink-muted">{r.manager?.name ?? '—'}</span> },
              { key: 'h', header: 'Hired', cell: (r) => <span className="whitespace-nowrap text-ink-muted">{formatDay(r.hireDate)}</span> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
    </>
  );
}
