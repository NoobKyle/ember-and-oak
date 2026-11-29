import { PAYMENT_TERMS, VENDOR_CATEGORIES } from '@ember/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { useProcurementMutation } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { MutationError } from '@/features/finance/components/common';
import { categoryLabel, termsLabel } from './common';

const EMPTY = { name: '', category: 'OTHER', contactName: '', email: '', phone: '', addressLine1: '', city: 'Dallas', state: 'TX', postalCode: '', paymentTerms: 'NET_30', accountNumber: '', taxIdRef: '', w9OnFile: false, requiresPo: false };

/** Create or edit a vendor. */
export function VendorDialog({ onClose, vendorId, initial }: { onClose: () => void; vendorId?: string; initial?: Partial<typeof EMPTY> }) {
  const navigate = useNavigate();
  const [v, setV] = useState({ ...EMPTY, ...initial });
  const save = useProcurementMutation(() => (vendorId ? procurementService.updateVendor(vendorId, v) : procurementService.createVendor(v)));
  const f = (key: keyof typeof EMPTY) => ({ value: String(v[key] ?? ''), onChange: (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value }) });
  return (
    <Dialog open onClose={onClose} size="lg" title={vendorId ? `Edit ${initial?.name}` : 'Add vendor'} description="All vendor details here are fictional."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={v.name.trim().length < 2} loading={save.isPending} onClick={async () => { const r = await save.mutateAsync(undefined); onClose(); if (!vendorId) navigate(`/vendors/${r.id}`); }}>{vendorId ? 'Save' : 'Add vendor'}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company name" htmlFor="v-name"><TextInput id="v-name" {...f('name')} /></Field>
        <Field label="Category" htmlFor="v-cat"><SelectInput id="v-cat" {...f('category')}>{VENDOR_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}</SelectInput></Field>
        <Field label="Contact person" htmlFor="v-contact"><TextInput id="v-contact" {...f('contactName')} /></Field>
        <Field label="Email" htmlFor="v-email"><TextInput id="v-email" type="email" {...f('email')} /></Field>
        <Field label="Phone" htmlFor="v-phone"><TextInput id="v-phone" {...f('phone')} /></Field>
        <Field label={<span className="inline-flex items-center gap-1">Payment terms <LearnTip topic="paymentTerms" /></span>} htmlFor="v-terms">
          <SelectInput id="v-terms" {...f('paymentTerms')}>{PAYMENT_TERMS.map((t) => <option key={t} value={t}>{termsLabel(t)}</option>)}</SelectInput>
        </Field>
        <Field label="Street address" className="sm:col-span-2" htmlFor="v-addr"><TextInput id="v-addr" {...f('addressLine1')} /></Field>
        <Field label="City" htmlFor="v-city"><TextInput id="v-city" {...f('city')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="State" htmlFor="v-state"><TextInput id="v-state" {...f('state')} /></Field>
          <Field label="ZIP" htmlFor="v-zip"><TextInput id="v-zip" {...f('postalCode')} /></Field>
        </div>
        <Field label="Our account number" htmlFor="v-acct"><TextInput id="v-acct" {...f('accountNumber')} /></Field>
        <Field label="Tax ID reference (fictional)" hint="Masked, e.g. **-***1234" htmlFor="v-tax"><TextInput id="v-tax" {...f('taxIdRef')} /></Field>
        <label className="inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="accent-accent" checked={v.w9OnFile} onChange={(e) => setV({ ...v, w9OnFile: e.target.checked })} /> W-9 on file</label>
        <label className="inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="accent-accent" checked={v.requiresPo} onChange={(e) => setV({ ...v, requiresPo: e.target.checked })} /> Invoices must reference a PO</label>
      </div>
      <div className="mt-3"><MutationError error={save.error} /></div>
    </Dialog>
  );
}
