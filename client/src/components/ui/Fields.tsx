import { forwardRef, useEffect, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';
import { formatMoneyInput, parseMoneyInput } from '@/utils/moneyInput';

export const inputClass =
  'block w-full rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:bg-surface-muted disabled:text-ink-muted';

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
  htmlFor?: string;
}

export function Field({ label, error, hint, className, children, htmlFor }: FieldProps) {
  return (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-ink-muted">{label}</label>
      {children}
      {error ? <p className="text-xs text-critical">{error}</p> : hint ? <p className="text-xs text-ink-subtle">{hint}</p> : null}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <input ref={ref} className={cn(inputClass, 'h-8', invalid && 'border-critical', className)} aria-invalid={invalid || undefined} {...props} />
  ),
);
TextInput.displayName = 'TextInput';

export const SelectInput = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  ({ className, invalid, children, ...props }, ref) => (
    <select ref={ref} className={cn(inputClass, 'h-8 pr-7', invalid && 'border-critical', className)} aria-invalid={invalid || undefined} {...props}>
      {children}
    </select>
  ),
);
SelectInput.displayName = 'SelectInput';

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(inputClass, 'py-1.5', className)} {...props} />
));
TextArea.displayName = 'TextArea';

interface MoneyInputProps {
  value: number;
  onChange: (cents: number) => void;
  id?: string;
  invalid?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

/**
 * Dollar text input that reports integer cents. Keeps the raw text while
 * typing and only normalizes on blur, so "12." isn't rewritten mid-entry.
 */
export function MoneyInput({ value, onChange, id, invalid, placeholder = '0.00', disabled, className, ...aria }: MoneyInputProps) {
  const [text, setText] = useState(formatMoneyInput(value));
  const [bad, setBad] = useState(false);

  useEffect(() => {
    if (parseMoneyInput(text) !== value) setText(formatMoneyInput(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className={cn('relative', className)}>
      <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-ink-subtle">$</span>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={invalid || bad || undefined}
        aria-label={aria['aria-label']}
        onChange={(e) => {
          setText(e.target.value);
          const cents = parseMoneyInput(e.target.value);
          setBad(cents === null);
          if (cents !== null) onChange(cents);
        }}
        onBlur={() => {
          const cents = parseMoneyInput(text);
          if (cents !== null) setText(formatMoneyInput(cents));
        }}
        className={cn(inputClass, 'tabular h-8 pl-5 text-right', (invalid || bad) && 'border-critical')}
      />
    </div>
  );
}
