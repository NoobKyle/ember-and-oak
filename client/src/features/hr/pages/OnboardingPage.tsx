import { ArrowLeft, Check, CheckCircle2, FileSignature, ScrollText, UserCheck } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { LearnPanel } from '@/components/ui/LearnTip';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useEmployee, useHrDocument, useHrMutation } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { MutationError } from '@/features/finance/components/common';
import { MarkdownView } from '../components/common';
import type { EmployeeProfile } from '../types';

/** The eight onboarding steps, in order, with the action for each. */
export function OnboardingPage() {
  const { id = '' } = useParams();
  const q = useEmployee(id);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  return <Wizard e={q.data} />;
}

function Wizard({ e }: { e: EmployeeProfile }) {
  const agreement = useHrMutation(() => hrService.generateAgreement(e.id));
  const handbook = useHrMutation(() => hrService.acknowledgeHandbook(e.id));
  const activate = useHrMutation(() => hrService.activate(e.id));
  const toggle = useHrMutation(({ taskId, done }: { taskId: string; done: boolean }) => hrService.toggleTask(e.id, taskId, done));
  const steps = e.onboarding?.steps ?? [];
  const tasks = e.checklist.filter((t) => t.kind === 'ONBOARDING');
  const active = e.status !== 'ONBOARDING';

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to={`/employees/${e.id}`} className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Profile</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Onboarding: {e.name}</h1>
        <StatusBadge status={e.status} />
      </div>
      <div className="mb-4"><LearnPanel topic="onboarding">{e.jobTitle} · starts {formatDay(e.hireDate)} · {e.payDescription}</LearnPanel></div>

      {active ? (
        <Card><p className="inline-flex items-center gap-2 text-sm text-good"><CheckCircle2 className="size-4" aria-hidden /> Onboarding complete{e.onboardingCompletedOn ? ` on ${formatDay(e.onboardingCompletedOn)}` : ''}. {e.name} is {e.status.toLowerCase().replace('_', ' ')}.</p></Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-1" title="Steps">
            <ol className="space-y-3">
              {steps.map((s, i) => (
                <li key={s.key} className="flex gap-3">
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold', s.done ? 'bg-good text-white' : 'bg-surface-muted text-ink-muted ring-1 ring-line')}>
                    {s.done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className={cn('text-sm font-medium', s.done ? 'text-ink' : 'text-ink')}>{s.label}{s.done && <span className="sr-only"> (done)</span>}</p>
                    <p className="text-xs text-ink-muted">{s.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <div className="space-y-5 lg:col-span-2">
            <Card title="5 · Employment agreement" action={
              <Button icon={<FileSignature className="size-4" />} loading={agreement.isPending} onClick={() => agreement.mutate(undefined)}>
                {e.onboarding?.agreementId ? 'Regenerate' : 'Generate agreement'}
              </Button>
            }>
              {e.onboarding?.agreementId ? <AgreementPreview id={e.onboarding.agreementId} /> : (
                <p className="text-sm text-ink-muted">Generates an at-will employment agreement from the company template using this employee’s title, pay, schedule terms and start date.</p>
              )}
              <MutationError error={agreement.error} />
            </Card>

            <Card title="6 · Onboarding checklist" flush>
              <ul className="divide-y divide-line">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 px-4 py-2.5">
                    <input type="checkbox" className="mt-1 accent-accent" checked={Boolean(t.completedOn)} aria-label={t.title}
                      onChange={(ev) => toggle.mutate({ taskId: t.id, done: ev.target.checked })} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink">{t.title}{!t.required && <span className="ml-1 text-xs text-ink-subtle">(optional)</span>}</p>
                      {t.description && <p className="text-xs text-ink-muted">{t.description}</p>}
                    </div>
                    {t.completedOn && <span className="text-xs text-ink-subtle">{formatDay(t.completedOn, 'short')}</span>}
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="7 · Handbook acknowledgment" action={
              e.handbookAcknowledgedOn ? <span className="text-sm text-good">Acknowledged {formatDay(e.handbookAcknowledgedOn)}</span>
                : <Button icon={<ScrollText className="size-4" />} loading={handbook.isPending} onClick={() => handbook.mutate(undefined)}>Record acknowledgment</Button>
            }>
              <p className="text-sm text-ink-muted">The employee has read the Employee Handbook (v2, January 2026), including scheduling, tips, food safety and conduct policies. <Link to="/employees/documents?type=HANDBOOK" className="text-accent-strong hover:underline">Open handbook</Link></p>
            </Card>

            <Card title="8 · Activate">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-muted">{e.onboarding?.canActivate ? 'All steps are complete. Activation makes the employee eligible for payroll and schedules a 90-day check-in.' : 'Complete steps 5–7 first.'}</p>
                <Button variant="primary" icon={<UserCheck className="size-4" />} disabled={!e.onboarding?.canActivate} loading={activate.isPending} onClick={() => activate.mutate(undefined)}>Activate employee</Button>
              </div>
              <div className="mt-2"><MutationError error={activate.error ?? toggle.error ?? handbook.error} /></div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function AgreementPreview({ id }: { id: string }) {
  const doc = useHrDocument(id);
  if (!doc.data?.body) return <Skeleton className="h-40 w-full" />;
  return (
    <div className="max-h-80 overflow-y-auto rounded-md border border-line bg-surface-muted p-4">
      <MarkdownView text={doc.data.body} />
    </div>
  );
}
