import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { useProcurementMutation } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';

/** Records a payment against an approved invoice (Dr AP / Cr checking). */
export function PayDialog({ inv, onClose }: { inv: { id: string; billNumber: string; balanceCents: number; vendor: { name: string } }; onClose: () => void }) {
  const today = useBusinessDate();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(inv.balanceCents);
  const [method, setMethod] = useState('ACH');
  const run = useProcurementMutation(() => procurementService.payInvoice(inv.id, { date, amountCents: amount, method }));
  return (
    <Dialog open onClose={onClose} title={`Pay ${inv.vendor.name} · ${inv.billNumber}`} description="Posts Dr Accounts Payable / Cr Business Checking."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={amount <= 0 || amount > inv.balanceCents} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Record payment</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date" htmlFor="py-date"><TextInput id="py-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Amount" htmlFor="py-amt"><MoneyInput id="py-amt" value={amount} onChange={setAmount} /></Field>
        <Field label="Method" htmlFor="py-method"><SelectInput id="py-method" value={method} onChange={(e) => setMethod(e.target.value)}><option value="ACH">ACH</option><option value="CHECK">Check</option><option value="CARD">Card</option></SelectInput></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
