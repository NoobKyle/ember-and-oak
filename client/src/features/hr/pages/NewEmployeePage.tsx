import { zodResolver } from '@hookform/resolvers/zod';
import { employeeCreateSchema, type EmployeeCreateInput } from '@ember/shared';
import { ArrowLeft } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import type { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { useDepartments } from '@/hooks/useCompany';
import { useEmployees, useHrMutation } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';

/** Onboarding steps 1–4: create the record, assign an ID, enter compensation and department. */
export function NewEmployeePage() {
  const navigate = useNavigate();
  const today = useBusinessDate();
  const departments = useDepartments({ status: 'ACTIVE' });
  const managers = useEmployees({ status: 'ACTIVE' });
  const form = useForm<z.input<typeof employeeCreateSchema>, unknown, EmployeeCreateInput>({
    resolver: zodResolver(employeeCreateSchema),
    defaultValues: { firstName: '', lastName: '', jobTitle: 'Barista', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 14_00, flsaStatus: 'NON_EXEMPT', hireDate: today, withholdingBps: 300, state: 'TX', city: 'Dallas' },
  });
  const create = useHrMutation((input: EmployeeCreateInput) => hrService.createEmployee(input));
  const payType = form.watch('payType');
  const e = form.formState.errors;

  return (
    <form onSubmit={form.handleSubmit(async (input) => {
      const created = await create.mutateAsync({ ...input, departmentId: input.departmentId || null, managerId: input.managerId || null });
      navigate(`/employees/${created.id}/onboarding`);
    })}>
      <div className="mb-4 flex items-center gap-3">
        <Link to="/employees/directory" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Directory</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">New employee</h1>
      </div>
      <div className="mb-4"><LearnPanel topic="onboarding">An employee ID is assigned automatically. The employee stays in onboarding until the agreement, checklist and handbook acknowledgment are complete.</LearnPanel></div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Person">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First name" error={e.firstName?.message} htmlFor="f-first"><TextInput id="f-first" {...form.register('firstName')} /></Field>
            <Field label="Last name" error={e.lastName?.message} htmlFor="f-last"><TextInput id="f-last" {...form.register('lastName')} /></Field>
            <Field label="Preferred name" htmlFor="f-pref"><TextInput id="f-pref" {...form.register('preferredName')} /></Field>
            <Field label="Start date" error={e.hireDate?.message} htmlFor="f-start"><TextInput id="f-start" type="date" {...form.register('hireDate')} /></Field>
            <Field label="Email" error={e.email?.message} htmlFor="f-email"><TextInput id="f-email" type="email" {...form.register('email')} /></Field>
            <Field label="Phone" htmlFor="f-phone"><TextInput id="f-phone" {...form.register('phone')} /></Field>
            <Field label="Street address" className="sm:col-span-2" htmlFor="f-addr"><TextInput id="f-addr" {...form.register('addressLine1')} /></Field>
            <Field label="City" htmlFor="f-city"><TextInput id="f-city" {...form.register('city')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="State" htmlFor="f-state"><TextInput id="f-state" {...form.register('state')} /></Field>
              <Field label="ZIP" htmlFor="f-zip"><TextInput id="f-zip" {...form.register('postalCode')} /></Field>
            </div>
            <Field label="Emergency contact" htmlFor="f-ec"><TextInput id="f-ec" {...form.register('emergencyContactName')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Relation" htmlFor="f-er"><TextInput id="f-er" {...form.register('emergencyContactRelation')} /></Field>
              <Field label="Their phone" htmlFor="f-ep"><TextInput id="f-ep" {...form.register('emergencyContactPhone')} /></Field>
            </div>
          </div>
        </Card>
        <Card title="Role and compensation">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Job title" error={e.jobTitle?.message} htmlFor="f-title"><TextInput id="f-title" {...form.register('jobTitle')} /></Field>
            <Field label="Department" htmlFor="f-dept">
              <SelectInput id="f-dept" {...form.register('departmentId')}>
                <option value="">Choose…</option>
                {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </SelectInput>
            </Field>
            <Field label="Manager" htmlFor="f-mgr">
              <SelectInput id="f-mgr" {...form.register('managerId')}>
                <option value="">None</option>
                {managers.data?.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.jobTitle}</option>)}
              </SelectInput>
            </Field>
            <Field label="Employment type" htmlFor="f-type">
              <SelectInput id="f-type" {...form.register('employmentType')}>
                <option value="FULL_TIME">Full-time</option><option value="PART_TIME">Part-time</option><option value="SEASONAL">Seasonal</option>
              </SelectInput>
            </Field>
            <Field label="Pay type" htmlFor="f-pay">
              <SelectInput id="f-pay" {...form.register('payType', { onChange: (ev) => form.setValue('flsaStatus', ev.target.value === 'HOURLY' ? 'NON_EXEMPT' : 'EXEMPT') })}>
                <option value="HOURLY">Hourly</option><option value="SALARY">Salary</option>
              </SelectInput>
            </Field>
            <Field label={payType === 'HOURLY' ? 'Hourly rate' : 'Annual salary'} error={e.payRateCents?.message} htmlFor="f-rate">
              <Controller control={form.control} name="payRateCents" render={({ field }) => <MoneyInput id="f-rate" value={field.value} onChange={field.onChange} />} />
            </Field>
            <Field label={<span className="inline-flex items-center gap-1">Overtime status <LearnTip topic="overtime" /></span>} htmlFor="f-flsa">
              <SelectInput id="f-flsa" {...form.register('flsaStatus')}>
                <option value="NON_EXEMPT">Non-exempt (overtime-eligible)</option>
                <option value="EXEMPT" disabled={payType === 'HOURLY'}>Exempt (salaried)</option>
              </SelectInput>
            </Field>
            <Field label="Federal withholding estimate (%)" hint="Simplified flat estimate. Educational only." htmlFor="f-wh">
              <Controller control={form.control} name="withholdingBps" render={({ field }) => (
                <TextInput id="f-wh" inputMode="decimal" defaultValue={((field.value ?? 300) / 100).toString()} onChange={(ev) => field.onChange(Math.round(Number(ev.target.value || 0) * 100))} />
              )} />
            </Field>
          </div>
          <div className="mt-3"><MutationError error={create.error} /></div>
          <div className="mt-4 flex justify-end border-t border-line pt-3">
            <Button type="submit" variant="primary" loading={create.isPending}>Create &amp; continue onboarding</Button>
          </div>
        </Card>
      </div>
    </form>
  );
}
