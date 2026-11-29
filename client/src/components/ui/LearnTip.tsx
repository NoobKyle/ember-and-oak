import { ACCOUNTING_GUIDE, HR_GUIDE, INVENTORY_GUIDE, OPERATIONS_GUIDE, PROCUREMENT_GUIDE, type GuideTopic as AccountingTopic, type HrGuideTopic, type InventoryGuideTopic, type OperationsGuideKey, type ProcurementGuideTopic } from '@ember/shared';
import { GraduationCap, Info } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useDismiss } from '@/hooks/useDismiss';
import { cn } from '@/utils/cn';

/** Accounting, HR, procurement, inventory and operations/compliance explanations share one lookup. */
const GUIDES = { ...ACCOUNTING_GUIDE, ...HR_GUIDE, ...PROCUREMENT_GUIDE, ...INVENTORY_GUIDE, ...OPERATIONS_GUIDE };
type GuideTopic = AccountingTopic | HrGuideTopic | ProcurementGuideTopic | InventoryGuideTopic | OperationsGuideKey;

/** Small "?" popover with a plain-language explanation, placed beside the figure it explains. */
export function LearnTip({ topic, children, className }: { topic: GuideTopic; children?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const guide = GUIDES[topic];

  return (
    <span ref={ref} className={cn('relative inline-flex align-middle', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Explain: ${guide.title}`}
        className="rounded-full p-0.5 text-ink-subtle hover:bg-surface-muted hover:text-accent-strong"
      >
        <Info className="size-3.5" />
      </button>
      {open && (
        <span role="dialog" aria-label={guide.title} className="absolute left-1/2 top-full z-40 mt-1 block w-72 -translate-x-1/2 rounded-md border border-line bg-surface p-3 text-left text-xs font-normal normal-case tracking-normal text-ink-muted shadow-lg">
          <span className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
            <GraduationCap className="size-3.5 text-accent" aria-hidden /> {guide.title}
          </span>
          <span className="block leading-relaxed">{guide.body}</span>
          {children && <span className="mt-2 block border-t border-line pt-2 leading-relaxed text-ink">{children}</span>}
        </span>
      )}
    </span>
  );
}

/** Inline explainer panel for the top of a page. */
export function LearnPanel({ topic, children }: { topic: GuideTopic; children?: ReactNode }) {
  const guide = GUIDES[topic];
  return (
    <div className="flex gap-2.5 rounded-md border border-line bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
      <GraduationCap className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
      <div>
        <p className="font-semibold text-ink">{guide.title}</p>
        <p className="mt-0.5 leading-relaxed">{guide.body}</p>
        {children && <p className="mt-1 leading-relaxed text-ink">{children}</p>}
      </div>
    </div>
  );
}
