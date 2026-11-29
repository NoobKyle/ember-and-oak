import { Plus, Target } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBudgets, useFinanceMutation } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { MutationError, useBusinessDate } from '../components/common';

export function BudgetsPage() {
  const budgets = useBudgets();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="Budgets" subtitle="Monthly revenue targets and spending limits"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New budget</Button>} />
      <div className="mb-4"><LearnPanel topic="budgets" /></div>
      <Card flush>
        <QueryState query={budgets} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Target} compact title="No budgets yet" />}>
          {(rows) => (
            <DataTable caption="Budgets" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Budget', cell: (r) => <Link to={`/finance/budgets/${r.id}`} className="font-medium text-accent-strong hover:underline">{r.name}</Link> },
              { key: 'y', header: 'Fiscal year', cell: (r) => `FY${r.fiscalYear}` },
              { key: 'r', header: 'Revenue target', numeric: true, cell: (r) => <Money cents={r.revenueTargetCents} decimals={false} /> },
              { key: 'e', header: 'Expense limit', numeric: true, cell: (r) => <Money cents={r.expenseLimitCents} decimals={false} /> },
              { key: 'p', header: 'Planned net income', numeric: true, cell: (r) => <Money cents={r.revenueTargetCents - r.expenseLimitCents} decimals={false} strong /> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && <CreateBudgetDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function CreateBudgetDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const year = Number(useBusinessDate().slice(0, 4)) + 1;
  const [name, setName] = useState(`FY${year} Operating Budget`);
  const [fiscalYear, setFiscalYear] = useState(year);
  const [basis, setBasis] = useState<'blank' | 'prior-year'>('prior-year');
  const [growth, setGrowth] = useState('3');
  const create = useFinanceMutation(() => financeService.createBudget({ name, fiscalYear, basis, growthBps: Math.round(Number(growth || 0) * 100) }));
  return (
    <Dialog open onClose={onClose} title="New budget" footer={
      <><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={create.isPending} onClick={async () => { const b = await create.mutateAsync(undefined); navigate(`/finance/budgets/${b.id}`); }}>Create</Button></>
    }>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2" htmlFor="b-name"><TextInput id="b-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Fiscal year" htmlFor="b-year"><TextInput id="b-year" type="number" value={fiscalYear} onChange={(e) => setFiscalYear(Number(e.target.value))} /></Field>
        <Field label="Start from" htmlFor="b-basis">
          <SelectInput id="b-basis" value={basis} onChange={(e) => setBasis(e.target.value as 'blank' | 'prior-year')}>
            <option value="prior-year">Prior-year actuals</option>
            <option value="blank">Blank</option>
          </SelectInput>
        </Field>
        {basis === 'prior-year' && (
          <Field label="Growth (%)" hint="Applied to each prior-year month" htmlFor="b-growth"><TextInput id="b-growth" inputMode="decimal" value={growth} onChange={(e) => setGrowth(e.target.value)} /></Field>
        )}
      </div>
      <div className="mt-2"><MutationError error={create.error} /></div>
    </Dialog>
  );
}
