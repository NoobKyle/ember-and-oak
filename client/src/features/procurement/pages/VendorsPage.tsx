import { VENDOR_CATEGORIES } from '@ember/shared';
import { Plus, Search, Truck } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useDebouncedValue } from '@/hooks/useNavigationData';
import { useVendors } from '@/hooks/useProcurement';
import { formatDay } from '@/utils/format';
import { categoryLabel, termsLabel, VendorLink } from '../components/common';
import { VendorDialog } from '../components/VendorDialog';

export function VendorsPage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useDebouncedValue(text.trim(), 200);
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const vendors = useVendors({ q: q || undefined, status: status || undefined, category: category || undefined });
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Vendors" subtitle="Suppliers and service providers" actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Add vendor</Button>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-subtle" aria-hidden />
            <TextInput aria-label="Search vendors" placeholder="Name, ID, contact or email" value={text} onChange={(e) => setText(e.target.value)} className="pl-8" />
          </div>
          <SelectInput aria-label="Status" className="w-auto" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All statuses</option><option value="ACTIVE">Active</option><option value="ON_HOLD">On hold</option><option value="INACTIVE">Inactive</option>
          </SelectInput>
          <SelectInput aria-label="Category" className="w-auto" value={category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>
            {VENDOR_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          </SelectInput>
          <LearnTip topic="vendorManagement" />
        </div>
        <QueryState query={vendors} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Truck} compact title="No vendors match" />}>
          {(rows) => (
            <DataTable caption="Vendors" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Vendor', cell: (r) => <span><VendorLink id={r.id} name={r.name} /><span className="block text-xs tabular text-ink-muted">{r.vendorNumber} · {categoryLabel(r.category)}</span></span> },
              { key: 'c', header: 'Contact', cell: (r) => <span className="text-ink-muted">{r.contactName ?? '—'}<span className="block text-xs">{r.email ?? r.phone ?? ''}</span></span> },
              { key: 't', header: 'Terms', cell: (r) => <span className="whitespace-nowrap">{termsLabel(r.paymentTerms)}{r.requiresPo && <Badge tone="info" className="ml-1.5">PO</Badge>}</span> },
              { key: 'k', header: 'Contract', cell: (r) => (r.contractStatus === 'NONE' ? <span className="text-ink-subtle">—</span> : <span><StatusBadge status={r.contractStatus} />{r.contractEndDate && <span className="block text-xs text-ink-muted">ends {formatDay(r.contractEndDate, 'short')}</span>}</span>) },
              { key: 's', header: 'Spend (12 mo)', numeric: true, cell: (r) => <Money cents={r.spend12mCents} decimals={false} /> },
              { key: 'o', header: 'Outstanding', numeric: true, cell: (r) => (r.outstandingCents ? <Money cents={r.outstandingCents} /> : <span className="text-ink-subtle">—</span>) },
              { key: 'a', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && <VendorDialog onClose={() => setCreating(false)} />}
    </>
  );
}
