import { ASSET_CATEGORIES, ASSET_CONDITIONS } from '@ember/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, MoneyInput, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { Money } from '@/components/ui/Money';
import { useEmployees } from '@/hooks/useHr';
import { useAssets, useInventoryMutation } from '@/hooks/useInventory';
import { useVendors } from '@/hooks/useProcurement';
import { inventoryService } from '@/services/inventoryService';
import { humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import type { AssetDetail, MaintenanceDetail, MaintenanceType } from '../types';
import { assetCategoryLabel, MAINTENANCE_LABELS } from './common';

const firstOfNextMonth = (day: string) => {
  const [y, m] = day.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 10);
};

/** Straight-line preview in the form: monthly charge and when it ends. */
function Preview({ costCents, salvageCents, life }: { costCents: number; salvageCents: number; life: number }) {
  if (costCents <= 0 || life <= 0 || salvageCents >= costCents) return null;
  return (
    <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">
      Depreciable cost <Money cents={costCents - salvageCents} /> ÷ {life} months ≈ <strong className="text-ink"><Money cents={Math.floor((costCents - salvageCents) / life)} /></strong> a month,
      straight-line, until book value reaches the salvage value of <Money cents={salvageCents} />.
    </p>
  );
}

export function NewAssetDialog({ onClose }: { onClose: () => void }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const vendors = useVendors({ status: 'ACTIVE' });
  const [f, setF] = useState({
    name: '', category: 'ESPRESSO_EQUIPMENT', make: '', model: '', serialNumber: '', location: 'Front bar', condition: 'EXCELLENT',
    purchaseDate: today, costCents: 0, salvageCents: 0, usefulLifeMonths: 60, depreciationStart: firstOfNextMonth(today),
    warrantyExpiresOn: '', vendorId: '', funding: 'VENDOR_BILL', billNumber: '', notes: '',
  });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const run = useInventoryMutation(() => inventoryService.createAsset({
    ...f, make: f.make || null, model: f.model || null, serialNumber: f.serialNumber || null, vendorId: f.vendorId || null,
    warrantyExpiresOn: f.warrantyExpiresOn || null, billNumber: f.billNumber || null, notes: f.notes || null,
  }));
  const invalid = !f.name.trim() || f.costCents <= 0 || f.salvageCents >= f.costCents || (f.funding === 'VENDOR_BILL' && !f.vendorId);
  return (
    <Dialog open onClose={onClose} size="lg" title="Add a fixed asset" description="Equipment, furniture and technology expected to last more than a year are capitalized and depreciated, not expensed when bought."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={invalid} loading={run.isPending} onClick={async () => { const a = await run.mutateAsync(undefined); onClose(); navigate(`/inventory/assets/${a.id}`); }}>Add asset</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor="as-name"><TextInput id="as-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Espresso grinder (guest)" /></Field>
        <Field label="Category" htmlFor="as-cat"><SelectInput id="as-cat" value={f.category} onChange={(e) => set({ category: e.target.value })}>{ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{assetCategoryLabel(c)}</option>)}</SelectInput></Field>
        <Field label="Make" htmlFor="as-make"><TextInput id="as-make" value={f.make} onChange={(e) => set({ make: e.target.value })} /></Field>
        <Field label="Model" htmlFor="as-model"><TextInput id="as-model" value={f.model} onChange={(e) => set({ model: e.target.value })} /></Field>
        <Field label="Serial number" htmlFor="as-serial"><TextInput id="as-serial" value={f.serialNumber} onChange={(e) => set({ serialNumber: e.target.value })} /></Field>
        <Field label="Location" htmlFor="as-loc"><TextInput id="as-loc" value={f.location} onChange={(e) => set({ location: e.target.value })} /></Field>
        <Field label="Condition" htmlFor="as-cond"><SelectInput id="as-cond" value={f.condition} onChange={(e) => set({ condition: e.target.value })}>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</SelectInput></Field>
        <Field label="Warranty expires" htmlFor="as-war"><TextInput id="as-war" type="date" value={f.warrantyExpiresOn} onChange={(e) => set({ warrantyExpiresOn: e.target.value })} /></Field>
      </div>
      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Purchase & depreciation</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <Field label="Purchase date" htmlFor="as-pd"><TextInput id="as-pd" type="date" max={today} value={f.purchaseDate} onChange={(e) => set({ purchaseDate: e.target.value })} /></Field>
        <Field label="Purchase cost" htmlFor="as-cost"><MoneyInput id="as-cost" value={f.costCents} onChange={(v) => set({ costCents: v })} /></Field>
        <Field label="Salvage value" htmlFor="as-salv" error={f.salvageCents >= f.costCents && f.costCents > 0 ? 'Must be below cost' : undefined}><MoneyInput id="as-salv" value={f.salvageCents} onChange={(v) => set({ salvageCents: v })} /></Field>
        <Field label="Useful life (months)" htmlFor="as-life"><TextInput id="as-life" type="number" min={1} max={480} value={f.usefulLifeMonths} onChange={(e) => set({ usefulLifeMonths: Math.max(1, Math.round(Number(e.target.value))) })} /></Field>
        <Field label="Depreciation starts" htmlFor="as-start" hint="Full month convention"><TextInput id="as-start" type="date" value={f.depreciationStart} onChange={(e) => set({ depreciationStart: e.target.value })} /></Field>
        <Field label="Method" htmlFor="as-method"><SelectInput id="as-method" disabled value="STRAIGHT_LINE"><option value="STRAIGHT_LINE">Straight-line</option></SelectInput></Field>
      </div>
      <Preview costCents={f.costCents} salvageCents={f.salvageCents} life={f.usefulLifeMonths} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="How it was paid" htmlFor="as-fund">
          <SelectInput id="as-fund" value={f.funding} onChange={(e) => set({ funding: e.target.value })}>
            <option value="VENDOR_BILL">Vendor invoice (draft bill to approve)</option>
            <option value="CARD">Business credit card (posts now)</option>
            <option value="CASH">Checking account (posts now)</option>
            <option value="RECORDED">Already recorded in the books</option>
          </SelectInput>
        </Field>
        <Field label="Supplier" htmlFor="as-vendor" error={f.funding === 'VENDOR_BILL' && !f.vendorId ? 'Choose the vendor that invoiced it' : undefined}>
          <SelectInput id="as-vendor" value={f.vendorId} onChange={(e) => set({ vendorId: e.target.value })}><option value="">—</option>{vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</SelectInput>
        </Field>
        {f.funding === 'VENDOR_BILL' && <Field label="Invoice number" htmlFor="as-bill"><TextInput id="as-bill" value={f.billNumber} onChange={(e) => set({ billNumber: e.target.value })} /></Field>}
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

/** Edit details and the depreciation estimate. Cost and start are locked once depreciation has posted. */
export function EditAssetDialog({ asset, onClose }: { asset: AssetDetail; onClose: () => void }) {
  const [f, setF] = useState({
    name: asset.name, location: asset.location ?? '', condition: asset.condition, status: asset.status, serialNumber: asset.serialNumber ?? '',
    warrantyExpiresOn: asset.warrantyExpiresOn ?? '', costCents: asset.costCents, salvageCents: asset.salvageCents,
    usefulLifeMonths: asset.usefulLifeMonths, depreciationStart: asset.depreciationStart, notes: asset.notes ?? '',
  });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const run = useInventoryMutation(() => inventoryService.updateAsset(asset.id, {
    name: f.name, location: f.location, condition: f.condition, status: f.status, serialNumber: f.serialNumber || null, notes: f.notes || null,
    warrantyExpiresOn: f.warrantyExpiresOn || null, salvageCents: f.salvageCents, usefulLifeMonths: f.usefulLifeMonths,
    ...(!asset.costLocked && { costCents: f.costCents }), ...(!asset.startLocked && { depreciationStart: f.depreciationStart }),
  }));
  const remaining = f.costCents - f.salvageCents - asset.accumulatedCents;
  const monthsLeft = f.usefulLifeMonths - asset.monthsPosted;
  return (
    <Dialog open onClose={onClose} size="lg" title={`Edit ${asset.assetTag}`}
      description={asset.monthsPosted ? `${asset.monthsPosted} months of depreciation are posted. Changes to salvage value or useful life apply from next month on (a change in estimate); past months are not restated.` : 'No depreciation has posted yet, so every field can change.'}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor="ea-name"><TextInput id="ea-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Location" htmlFor="ea-loc"><TextInput id="ea-loc" value={f.location} onChange={(e) => set({ location: e.target.value })} /></Field>
        <Field label="Condition" htmlFor="ea-cond"><SelectInput id="ea-cond" value={f.condition} onChange={(e) => set({ condition: e.target.value })}>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</SelectInput></Field>
        <Field label="Status" htmlFor="ea-status"><SelectInput id="ea-status" value={f.status} onChange={(e) => set({ status: e.target.value })}>{['IN_SERVICE', 'UNDER_REPAIR', 'RETIRED'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</SelectInput></Field>
        <Field label="Serial number" htmlFor="ea-serial"><TextInput id="ea-serial" value={f.serialNumber} onChange={(e) => set({ serialNumber: e.target.value })} /></Field>
        <Field label="Warranty expires" htmlFor="ea-war"><TextInput id="ea-war" type="date" value={f.warrantyExpiresOn} onChange={(e) => set({ warrantyExpiresOn: e.target.value })} /></Field>
      </div>
      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Depreciation (straight-line)</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-4">
        <Field label="Purchase cost" htmlFor="ea-cost" hint={asset.costLocked ? 'Locked: depreciation posted' : undefined}><MoneyInput id="ea-cost" disabled={asset.costLocked} value={f.costCents} onChange={(v) => set({ costCents: v })} /></Field>
        <Field label="Salvage value" htmlFor="ea-salv"><MoneyInput id="ea-salv" value={f.salvageCents} onChange={(v) => set({ salvageCents: v })} /></Field>
        <Field label="Useful life (months)" htmlFor="ea-life" hint={`${asset.monthsPosted} posted`}><TextInput id="ea-life" type="number" min={Math.max(1, asset.monthsPosted)} value={f.usefulLifeMonths} onChange={(e) => set({ usefulLifeMonths: Math.round(Number(e.target.value)) })} /></Field>
        <Field label="Depreciation starts" htmlFor="ea-start" hint={asset.startLocked ? 'Locked' : undefined}><TextInput id="ea-start" type="date" disabled={asset.startLocked} value={f.depreciationStart} onChange={(e) => set({ depreciationStart: e.target.value })} /></Field>
      </div>
      {monthsLeft > 0 && remaining > 0 && (
        <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">
          Remaining to depreciate <Money cents={remaining} /> over {monthsLeft} months ≈ <strong className="text-ink"><Money cents={Math.floor(remaining / monthsLeft)} /></strong> a month from here.
        </p>
      )}
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

const MAINTENANCE_TYPES = Object.keys(MAINTENANCE_LABELS) as MaintenanceType[];

export function NewMaintenanceDialog({ onClose, assetId, initialType = 'REQUEST' }: { onClose: () => void; assetId?: string; initialType?: MaintenanceType }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const assets = useAssets({});
  const vendors = useVendors({ status: 'ACTIVE' });
  const people = useEmployees({ status: 'ACTIVE' });
  const [f, setF] = useState({ type: initialType, title: '', description: '', assetId: assetId ?? '', vendorId: '', assignedEmployeeId: '', priority: 'MEDIUM', dueDate: today, recurrence: '', requestedById: '', claimRef: '', assetDown: false });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const asset = assets.data?.find((a) => a.id === f.assetId);
  const run = useInventoryMutation(() => inventoryService.createMaintenance({
    ...f, description: f.description || null, assetId: f.assetId || null, vendorId: f.vendorId || null, recurrence: f.recurrence || null,
    requestedById: f.requestedById || null, claimRef: f.claimRef || null, assignedEmployeeId: f.assignedEmployeeId || null,
  }));
  const warrantyGone = f.type === 'WARRANTY_CLAIM' && asset && (asset.warrantyDaysLeft === null || asset.warrantyDaysLeft < 0);
  return (
    <Dialog open onClose={onClose} size="lg" title="New maintenance request" description="Requests, repairs, preventive work, inspections and warranty claims. Naming a vendor or technician assigns it; costs are recorded when the work is resolved."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={f.title.trim().length < 3 || (f.type === 'WARRANTY_CLAIM' && !f.assetId)} loading={run.isPending} onClick={async () => { const t = await run.mutateAsync(undefined); onClose(); navigate(`/operations/maintenance/${t.id}`); }}>Log {MAINTENANCE_LABELS[f.type].toLowerCase()}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type" htmlFor="mt-type"><SelectInput id="mt-type" value={f.type} onChange={(e) => set({ type: e.target.value as MaintenanceType })}>{MAINTENANCE_TYPES.map((t) => <option key={t} value={t}>{MAINTENANCE_LABELS[t]}</option>)}</SelectInput></Field>
        <Field label="Title" htmlFor="mt-title"><TextInput id="mt-title" value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Steam wand leaking" /></Field>
        <Field label="Asset" htmlFor="mt-asset" error={warrantyGone ? 'This asset is out of warranty' : undefined}>
          <SelectInput id="mt-asset" value={f.assetId} onChange={(e) => set({ assetId: e.target.value })}><option value="">— (building / general)</option>{assets.data?.map((a) => <option key={a.id} value={a.id}>{a.assetTag} {a.name}</option>)}</SelectInput>
        </Field>
        <Field label="Service provider" htmlFor="mt-vendor"><SelectInput id="mt-vendor" value={f.vendorId} onChange={(e) => set({ vendorId: e.target.value })}><option value="">— (in-house)</option>{vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</SelectInput></Field>
        <Field label="In-house technician" htmlFor="mt-tech"><SelectInput id="mt-tech" value={f.assignedEmployeeId} onChange={(e) => set({ assignedEmployeeId: e.target.value })}><option value="">— (unassigned)</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectInput></Field>
        <Field label="Priority" htmlFor="mt-pri"><SelectInput id="mt-pri" value={f.priority} onChange={(e) => set({ priority: e.target.value })}>{['LOW', 'MEDIUM', 'HIGH'].map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</SelectInput></Field>
        <Field label="Due" htmlFor="mt-due"><TextInput id="mt-due" type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
        <Field label="Reported by" htmlFor="mt-by"><SelectInput id="mt-by" value={f.requestedById} onChange={(e) => set({ requestedById: e.target.value })}><option value="">—</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectInput></Field>
        {f.type === 'WARRANTY_CLAIM'
          ? <Field label="Claim reference" htmlFor="mt-claim"><TextInput id="mt-claim" value={f.claimRef} onChange={(e) => set({ claimRef: e.target.value })} /></Field>
          : <Field label="Repeats" htmlFor="mt-rec"><SelectInput id="mt-rec" value={f.recurrence} onChange={(e) => set({ recurrence: e.target.value })}><option value="">Does not repeat</option>{['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL'].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</SelectInput></Field>}
      </div>
      <Field className="mt-3" label="Details" htmlFor="mt-desc"><TextArea id="mt-desc" rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      {f.assetId && (
        <label className="mt-3 flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="accent-accent" checked={f.assetDown} onChange={(e) => set({ assetDown: e.target.checked })} /> The equipment is out of service until this is fixed
        </label>
      )}
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function CompleteMaintenanceDialog({ task, onClose }: { task: MaintenanceDetail; onClose: () => void }) {
  const today = useBusinessDate();
  const [f, setF] = useState({
    completedOn: today, resolution: '', costMethod: task.type === 'WARRANTY_CLAIM' ? 'WARRANTY' : task.vendor ? 'VENDOR_BILL' : 'NONE',
    costCents: 0, billNumber: '', inspectionResult: 'PASS', claimStatus: 'APPROVED', recoveredCents: 0,
  });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const run = useInventoryMutation(() => inventoryService.completeMaintenance(task.id, {
    completedOn: f.completedOn, resolution: f.resolution, costMethod: f.costMethod, costCents: f.costCents, billNumber: f.billNumber || null,
    ...(task.type === 'INSPECTION' && { inspectionResult: f.inspectionResult }),
    ...(task.type === 'WARRANTY_CLAIM' && { claimStatus: f.claimStatus, recoveredCents: f.recoveredCents || null }),
  }));
  const needsCost = f.costMethod === 'VENDOR_BILL' || f.costMethod === 'CARD';
  return (
    <Dialog open onClose={onClose} size="lg" title={`Resolve: ${task.title}`} description="Record what was done and how the cost hits the books: a vendor invoice goes to Payables for approval (Dr 6400 Repairs & Maintenance / Cr Accounts Payable); a card charge posts now."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={f.resolution.trim().length < 3 || (needsCost && f.costCents <= 0)} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Mark resolved</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Resolved on" htmlFor="cm-date"><TextInput id="cm-date" type="date" max={today} value={f.completedOn} onChange={(e) => set({ completedOn: e.target.value })} /></Field>
        <Field label="Cost" htmlFor="cm-method">
          <SelectInput id="cm-method" value={f.costMethod} onChange={(e) => set({ costMethod: e.target.value })}>
            <option value="VENDOR_BILL" disabled={!task.vendor}>Vendor invoice{task.vendor ? ` (${task.vendor.name})` : ' (set a provider first)'}</option>
            <option value="CARD">Paid by card</option>
            <option value="WARRANTY">Covered by warranty</option>
            <option value="NONE">No cost (in-house)</option>
          </SelectInput>
        </Field>
        {needsCost && <Field label="Amount" htmlFor="cm-cost"><MoneyInput id="cm-cost" value={f.costCents} onChange={(v) => set({ costCents: v })} /></Field>}
        {f.costMethod === 'VENDOR_BILL' && <Field label="Invoice number" htmlFor="cm-bill"><TextInput id="cm-bill" value={f.billNumber} onChange={(e) => set({ billNumber: e.target.value })} /></Field>}
        {task.type === 'INSPECTION' && (
          <Field label="Result" htmlFor="cm-res" hint="Needs attention or fail opens a follow-up repair">
            <SelectInput id="cm-res" value={f.inspectionResult} onChange={(e) => set({ inspectionResult: e.target.value })}><option value="PASS">Pass</option><option value="NEEDS_ATTENTION">Needs attention</option><option value="FAIL">Fail</option></SelectInput>
          </Field>
        )}
        {task.type === 'WARRANTY_CLAIM' && (
          <>
            <Field label="Claim outcome" htmlFor="cm-claim"><SelectInput id="cm-claim" value={f.claimStatus} onChange={(e) => set({ claimStatus: e.target.value })}><option value="APPROVED">Approved</option><option value="DENIED">Denied</option></SelectInput></Field>
            <Field label="Value covered" htmlFor="cm-rec"><MoneyInput id="cm-rec" value={f.recoveredCents} onChange={(v) => set({ recoveredCents: v })} /></Field>
          </>
        )}
      </div>
      <Field className="mt-3" label="What was done" htmlFor="cm-resol"><TextArea id="cm-resol" rows={3} value={f.resolution} onChange={(e) => set({ resolution: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
