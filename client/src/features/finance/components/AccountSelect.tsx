import { forwardRef, type SelectHTMLAttributes } from 'react';
import { SelectInput } from '@/components/ui/Fields';
import { useAccounts } from '@/hooks/useFinance';
import type { LedgerAccount } from '../types';

const TYPE_LABELS: Record<LedgerAccount['type'], string> = {
  ASSET: 'Assets', LIABILITY: 'Liabilities', EQUITY: 'Equity', REVENUE: 'Revenue', EXPENSE: 'Expenses',
};

interface Props extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  /** Limit to some account types or a predicate. */
  filter?: (a: LedgerAccount) => boolean;
  invalid?: boolean;
  placeholder?: string;
}

/** Account picker grouped by type, showing code and name. Inactive accounts are excluded. */
export const AccountSelect = forwardRef<HTMLSelectElement, Props>(({ filter, placeholder = 'Choose account…', ...props }, ref) => {
  const { data: accounts = [] } = useAccounts();
  const options = accounts.filter((a) => a.isActive && (!filter || filter(a)));
  const groups = (Object.keys(TYPE_LABELS) as LedgerAccount['type'][]).map((t) => ({ type: t, items: options.filter((a) => a.type === t) })).filter((g) => g.items.length);

  return (
    <SelectInput ref={ref} {...props}>
      <option value="">{placeholder}</option>
      {groups.map((g) => (
        <optgroup key={g.type} label={TYPE_LABELS[g.type]}>
          {g.items.map((a) => (
            <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
          ))}
        </optgroup>
      ))}
    </SelectInput>
  );
});
AccountSelect.displayName = 'AccountSelect';
