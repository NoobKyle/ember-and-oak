import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, MoneyInput, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { useLegalMutation } from '@/hooks/useLegal';
import { useVendors } from '@/hooks/useProcurement';
import { legalService } from '@/services/legalService';
import { humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { PersonSelect } from '@/features/operations/components/common';
import type { Contract, Filing, LegalRecordDetail, Policy, Violation } from '../types';

const plusYear = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`;

export function MarkFiledDialog({ filing, onClose }: { filing: Filing; onClose: () => void }) {
  const today = useBusinessDate();
  const [f, setF] = useState({ completedOn: today, completedById: '', confirmationRef: '', notes: '' });
  const run = useLegalMutation(() => legalService.completeFiling(filing.id, { ...f, confirmationRef: f.confirmationRef || null, notes: f.notes || null }));
  return (
    <Dialog open onClose={onClose} title={`Mark filed: ${filing.title}`} description={filing.recurrence && filing.recurrence !== 'ONE_TIME' ? 'The next period is scheduled automatically on the filing rule, moved to the next business day if it lands on a weekend or holiday.' : undefined}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.completedById} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Mark filed</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Filed on" htmlFor="mf-date"><TextInput id="mf-date" type="date" max={today} value={f.completedOn} onChange={(e) => setF({ ...f, completedOn: e.target.value })} /></Field>
        <PersonSelect id="mf-by" label="Filed by" value={f.completedById} onChange={(v) => setF({ ...f, completedById: v })} />
        <Field className="sm:col-span-2" label="Confirmation number" htmlFor="mf-ref" hint="Keep the agency’s confirmation as proof of filing"><TextInput id="mf-ref" value={f.confirmationRef} onChange={(e) => setF({ ...f, confirmationRef: e.target.value })} /></Field>
      </div>
      <Field className="mt-3" label="Notes" htmlFor="mf-notes"><TextArea id="mf-notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function NewFilingDialog({ onClose }: { onClose: () => void }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const [f, setF] = useState({ title: '', category: 'TAX', authority: '', dueDate: today, recurrence: 'ONE_TIME', rule: '', description: '' });
  const run = useLegalMutation(() => legalService.createFiling({ ...f, rule: f.rule || null, description: f.description || null }));
  return (
    <Dialog open onClose={onClose} title="Add a compliance deadline" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={f.title.trim().length < 3 || f.authority.trim().length < 2} loading={run.isPending} onClick={async () => { const c = await run.mutateAsync(undefined); onClose(); navigate(`/legal/compliance/${c.id}`); }}>Add deadline</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="What is due" htmlFor="nf-title"><TextInput id="nf-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Dallas County business personal property rendition – 2027" /></Field>
        <Field label="Category" htmlFor="nf-cat"><SelectInput id="nf-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{['TAX', 'PERMIT', 'INSURANCE', 'LICENSE', 'LABOR', 'CORPORATE'].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</SelectInput></Field>
        <Field label="Authority" htmlFor="nf-auth"><TextInput id="nf-auth" value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })} placeholder="e.g. Dallas Central Appraisal District" /></Field>
        <Field label="Due" htmlFor="nf-due" hint="Weekend and holiday dates move to the next business day"><TextInput id="nf-due" type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
        <Field label="Repeats" htmlFor="nf-rec"><SelectInput id="nf-rec" value={f.recurrence} onChange={(e) => setF({ ...f, recurrence: e.target.value })}>{['ONE_TIME', 'MONTHLY', 'QUARTERLY', 'ANNUAL'].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</SelectInput></Field>
      </div>
      <Field className="mt-3" label="Notes" htmlFor="nf-desc"><TextArea id="nf-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function RenewRecordDialog({ record, onClose }: { record: LegalRecordDetail; onClose: () => void }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const [f, setF] = useState({ issuedOn: today, expiresOn: record.expiresOn ? plusYear(record.expiresOn) : '', referenceNumber: record.referenceNumber ?? '', feeNote: '' });
  const run = useLegalMutation(() => legalService.renewRecord(record.id, { issuedOn: f.issuedOn, expiresOn: f.expiresOn || null, referenceNumber: f.referenceNumber || null, feeNote: f.feeNote || null }));
  return (
    <Dialog open onClose={onClose} title={`Renew: ${record.title}`} description="Records the new term. The current term is kept as superseded so the history stays intact."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={run.isPending} onClick={async () => { const r = await run.mutateAsync(undefined); onClose(); navigate(`/legal/records/${r.id}`); }}>Record renewal</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Issued on" htmlFor="rr-iss"><TextInput id="rr-iss" type="date" max={today} value={f.issuedOn} onChange={(e) => setF({ ...f, issuedOn: e.target.value })} /></Field>
        <Field label="New expiry" htmlFor="rr-exp"><TextInput id="rr-exp" type="date" value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} /></Field>
        <Field label="Reference number" htmlFor="rr-ref"><TextInput id="rr-ref" value={f.referenceNumber} onChange={(e) => setF({ ...f, referenceNumber: e.target.value })} /></Field>
        <Field label="Fee / note" htmlFor="rr-fee"><TextInput id="rr-fee" value={f.feeNote} onChange={(e) => setF({ ...f, feeNote: e.target.value })} placeholder="e.g. $495 paid by card" /></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function RenewContractDialog({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const [f, setF] = useState({ newEndDate: contract.endDate ? plusYear(contract.endDate) : '', annualValueCents: contract.annualValueCents ?? 0, note: '' });
  const run = useLegalMutation(() => legalService.renewContract(contract.id, { newEndDate: f.newEndDate, annualValueCents: f.annualValueCents || null, note: f.note || null }));
  return (
    <Dialog open onClose={onClose} title={`Renew ${contract.contractNumber ?? ''} ${contract.title}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.newEndDate} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Extend term</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="New end date" htmlFor="rc-end"><TextInput id="rc-end" type="date" value={f.newEndDate} onChange={(e) => setF({ ...f, newEndDate: e.target.value })} /></Field>
        <Field label="Annual value" htmlFor="rc-val"><MoneyInput id="rc-val" value={f.annualValueCents} onChange={(v) => setF({ ...f, annualValueCents: v })} /></Field>
      </div>
      <Field className="mt-3" label="Note" htmlFor="rc-note"><TextInput id="rc-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Same pricing; signed copy filed" /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function RenewPolicyDialog({ policy, onClose }: { policy: Policy; onClose: () => void }) {
  const start = policy.expiresOn.endsWith('12-31') ? `${Number(policy.expiresOn.slice(0, 4)) + 1}-01-01` : policy.expiresOn;
  const navigate = useNavigate();
  const [f, setF] = useState({ policyNumber: '', effectiveOn: start, expiresOn: plusYear(policy.expiresOn), premiumCents: Math.round(policy.premiumCents * 1.12), deductibleCents: policy.deductibleCents, notes: '' });
  const run = useLegalMutation(() => legalService.renewPolicy(policy.id, { ...f, notes: f.notes || null }));
  return (
    <Dialog open onClose={onClose} title={`Bind renewal: ${policy.title}`} description="Records the new policy term and keeps the old one as renewed. Premium installments keep arriving as vendor bills in Payables."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={f.policyNumber.trim().length < 3} loading={run.isPending} onClick={async () => { const p = await run.mutateAsync(undefined); onClose(); navigate(`/legal/insurance/${p.id}`); }}>Bind renewal</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="New policy number" htmlFor="rp-num"><TextInput id="rp-num" value={f.policyNumber} onChange={(e) => setF({ ...f, policyNumber: e.target.value })} placeholder="From the carrier’s binder" /></Field>
        <Field label="Effective" htmlFor="rp-eff"><TextInput id="rp-eff" type="date" value={f.effectiveOn} onChange={(e) => setF({ ...f, effectiveOn: e.target.value })} /></Field>
        <Field label="Expires" htmlFor="rp-exp"><TextInput id="rp-exp" type="date" value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} /></Field>
        <Field label="Annual premium" htmlFor="rp-prem" hint={`Current ${(policy.premiumCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`}><MoneyInput id="rp-prem" value={f.premiumCents} onChange={(v) => setF({ ...f, premiumCents: v })} /></Field>
        <Field label="Deductible" htmlFor="rp-ded"><MoneyInput id="rp-ded" value={f.deductibleCents} onChange={(v) => setF({ ...f, deductibleCents: v })} /></Field>
      </div>
      <Field className="mt-3" label="Notes" htmlFor="rp-notes"><TextInput id="rp-notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function NewContractDialog({ onClose }: { onClose: () => void }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const vendors = useVendors({});
  const [f, setF] = useState({
    title: '', type: 'SERVICE', vendorId: '', counterparty: '', startDate: today, endDate: '', noticeDays: 30, autoRenew: false,
    annualValueCents: 0, paymentTerms: '', terms: '',
  });
  const run = useLegalMutation(() => legalService.createContract({
    ...f, vendorId: f.vendorId || null, counterparty: f.vendorId ? null : f.counterparty, endDate: f.endDate || null, renewalDate: f.autoRenew && f.endDate ? f.endDate : null,
    noticeDays: f.noticeDays || null, annualValueCents: f.annualValueCents || null, paymentTerms: f.paymentTerms || null, terms: f.terms || null,
  }));
  const valid = f.title.trim().length >= 3 && (f.vendorId || f.counterparty.trim().length >= 2);
  return (
    <Dialog open onClose={onClose} size="lg" title="Add a contract" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} loading={run.isPending} onClick={async () => { const c = await run.mutateAsync(undefined); onClose(); navigate(`/legal/contracts/${c.id}`); }}>Add contract</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Contract name" htmlFor="nc-title"><TextInput id="nc-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Type" htmlFor="nc-type"><SelectInput id="nc-type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{['SERVICE', 'SUPPLY', 'LEASE', 'UTILITY', 'INSURANCE', 'SOFTWARE', 'FINANCING', 'CORPORATE'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</SelectInput></Field>
        <Field label="Vendor" htmlFor="nc-vendor"><SelectInput id="nc-vendor" value={f.vendorId} onChange={(e) => setF({ ...f, vendorId: e.target.value })}><option value="">Not a vendor (enter the party)</option>{vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</SelectInput></Field>
        {!f.vendorId && <Field className="sm:col-span-2" label="Other party" htmlFor="nc-cp"><TextInput id="nc-cp" value={f.counterparty} onChange={(e) => setF({ ...f, counterparty: e.target.value })} /></Field>}
        <Field label="Effective" htmlFor="nc-start"><TextInput id="nc-start" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
        <Field label="Expires" htmlFor="nc-end" hint="Leave blank for month-to-month"><TextInput id="nc-end" type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
        <Field label="Notice to cancel (days)" htmlFor="nc-notice"><TextInput id="nc-notice" type="number" min={0} value={f.noticeDays} onChange={(e) => setF({ ...f, noticeDays: Number(e.target.value) })} /></Field>
        <Field label="Annual value" htmlFor="nc-val"><MoneyInput id="nc-val" value={f.annualValueCents} onChange={(v) => setF({ ...f, annualValueCents: v })} /></Field>
        <Field label="Payment terms" htmlFor="nc-pay"><TextInput id="nc-pay" value={f.paymentTerms} onChange={(e) => setF({ ...f, paymentTerms: e.target.value })} placeholder="e.g. Net 30" /></Field>
        <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" className="accent-accent" checked={f.autoRenew} onChange={(e) => setF({ ...f, autoRenew: e.target.checked })} />Renews automatically</label>
      </div>
      <Field className="mt-3" label="Key terms" htmlFor="nc-terms"><TextArea id="nc-terms" rows={3} value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function RecordInspectionDialog({ onClose }: { onClose: () => void }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const [f, setF] = useState({ date: today, authority: 'City of Dallas, Environmental Health', type: 'ROUTINE', inspector: '', score: '', result: 'PASS', notes: '', followUpDue: '', nextExpected: '' });
  const [violations, setViolations] = useState<Violation[]>([]);
  const run = useLegalMutation(() => legalService.createInspection({
    ...f, score: f.score === '' ? null : Number(f.score), inspector: f.inspector || null, notes: f.notes || null, followUpDue: f.followUpDue || null, nextExpected: f.nextExpected || null, violations,
  }));
  const needsFollowUp = violations.some((v) => !v.corrected) && !f.followUpDue;
  return (
    <Dialog open onClose={onClose} size="lg" title="Record an inspection" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={(f.result !== 'PASS' && violations.length === 0) || needsFollowUp} loading={run.isPending} onClick={async () => { const i = await run.mutateAsync(undefined); onClose(); navigate(`/legal/inspections/${i.id}`); }}>Save inspection</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date" htmlFor="ri-date"><TextInput id="ri-date" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Type" htmlFor="ri-type"><SelectInput id="ri-type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{['ROUTINE', 'FOLLOW_UP', 'COMPLAINT', 'FIRE', 'PRE_OPENING'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</SelectInput></Field>
        <Field label="Result" htmlFor="ri-res"><SelectInput id="ri-res" value={f.result} onChange={(e) => setF({ ...f, result: e.target.value })}><option value="PASS">Pass</option><option value="PASS_WITH_VIOLATIONS">Pass with violations</option><option value="FAIL">Fail</option></SelectInput></Field>
        <Field className="sm:col-span-2" label="Authority" htmlFor="ri-auth"><TextInput id="ri-auth" value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })} /></Field>
        <Field label="Score" htmlFor="ri-score"><TextInput id="ri-score" type="number" min={0} max={100} value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} /></Field>
        <Field label="Inspector" htmlFor="ri-insp"><TextInput id="ri-insp" value={f.inspector} onChange={(e) => setF({ ...f, inspector: e.target.value })} /></Field>
        <Field label="Correct by" htmlFor="ri-fu" error={needsFollowUp ? 'Required for uncorrected violations' : undefined}><TextInput id="ri-fu" type="date" value={f.followUpDue} onChange={(e) => setF({ ...f, followUpDue: e.target.value })} /></Field>
        <Field label="Next expected" htmlFor="ri-next"><TextInput id="ri-next" type="date" value={f.nextExpected} onChange={(e) => setF({ ...f, nextExpected: e.target.value })} /></Field>
      </div>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">Violations cited</legend>
        <div className="mt-2 space-y-2">
          {violations.map((v, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[6rem_1fr_7rem_auto_auto]">
              <TextInput aria-label="Code" placeholder="Code" value={v.code} onChange={(e) => setViolations(violations.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} />
              <TextInput aria-label="Description" placeholder="What was cited" value={v.description} onChange={(e) => setViolations(violations.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <SelectInput aria-label="Severity" value={v.severity} onChange={(e) => setViolations(violations.map((x, j) => (j === i ? { ...x, severity: e.target.value as Violation['severity'] } : x)))}><option value="MINOR">Minor</option><option value="MAJOR">Major</option><option value="CRITICAL">Critical</option></SelectInput>
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="accent-accent" checked={v.corrected} onChange={(e) => setViolations(violations.map((x, j) => (j === i ? { ...x, corrected: e.target.checked, correctedOn: e.target.checked ? f.date : null } : x)))} />Corrected on site</label>
              <Button variant="ghost" aria-label="Remove violation" icon={<Trash2 className="size-4" />} onClick={() => setViolations(violations.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button icon={<Plus className="size-4" />} onClick={() => setViolations([...violations, { code: '', description: '', severity: 'MINOR', corrected: false }])}>Add violation</Button>
        </div>
      </fieldset>
      <Field className="mt-3" label="Notes" htmlFor="ri-notes"><TextArea id="ri-notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
