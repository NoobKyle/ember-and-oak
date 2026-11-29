import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeTone = 'neutral' | 'accent' | 'good' | 'warning' | 'serious' | 'critical' | 'info';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-muted text-ink-muted ring-line-strong',
  accent: 'bg-accent-soft text-accent-strong ring-accent/30',
  good: 'bg-good-soft text-good ring-good/25',
  warning: 'bg-warning-soft text-warning ring-warning/25',
  serious: 'bg-serious-soft text-serious ring-serious/25',
  critical: 'bg-critical-soft text-critical ring-critical/25',
  info: 'bg-info-soft text-info ring-info/25',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium leading-4 ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
