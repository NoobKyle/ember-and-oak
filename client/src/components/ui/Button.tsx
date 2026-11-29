import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/utils/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-strong disabled:bg-accent/50',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-surface-muted disabled:text-ink-subtle',
  ghost: 'text-ink-muted hover:bg-surface-muted hover:text-ink disabled:text-ink-subtle',
  danger: 'border border-critical/30 bg-surface text-critical hover:bg-critical-soft disabled:opacity-50',
};

const base = 'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({ variant = 'secondary', loading, icon, className, children, disabled, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(base, variants[variant], className)} disabled={disabled || loading} {...props}>
      {loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function ButtonLink({ to, variant = 'secondary', icon, children, className, download }: { to: string; variant?: Variant; icon?: ReactNode; children: ReactNode; className?: string; download?: boolean }) {
  if (download) {
    return (
      <a href={to} download className={cn(base, variants[variant], className)}>
        {icon}
        {children}
      </a>
    );
  }
  return (
    <Link to={to} className={cn(base, variants[variant], className)}>
      {icon}
      {children}
    </Link>
  );
}
