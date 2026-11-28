import type { InputHTMLAttributes } from 'react';
import type { FieldError, UseFormRegisterReturn } from 'react-hook-form';
import { cn } from '@/utils/cn';

interface FormFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'name'> {
  label: string;
  registration: UseFormRegisterReturn;
  error?: FieldError;
  hint?: string;
}

/**
 * Labeled input bound to React Hook Form. Pair with zodResolver and a schema
 * from @ember/shared so the client and server validate identically.
 */
export function FormField({ label, registration, error, hint, id, className, ...props }: FormFieldProps) {
  const inputId = id ?? registration.name;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={inputId} className="block text-sm font-medium text-espresso-800">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={cn(
          'block w-full rounded-lg border bg-white px-3 py-2 text-sm shadow-sm outline-none transition',
          'focus:border-ember-500 focus:ring-2 focus:ring-ember-500/20',
          error ? 'border-red-400' : 'border-espresso-200',
        )}
        {...registration}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-xs text-red-600">
          {error.message}
        </p>
      ) : (
        hint && (
          <p id={`${inputId}-hint`} className="text-xs text-espresso-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
