import { PAYMENT_METHODS, type PaymentFormInput } from '@ember/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { Money } from '@/components/ui/Money';
import { useFinanceMutation } from '@/hooks/useFinance';
import { humanize } from '@/utils/format';
import { AccountSelect } from './AccountSelect';
import { MutationError, useBusinessDate } from './common';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  balanceCents: number;
  direction: 'out' | 'in';
  submit: (input: PaymentFormInput) => Promise<unknown>;
}

/** Records a payment against a bill (money out) or an invoice (money in). Partial amounts allowed. */
export function PaymentDialog({ open, onClose, title, balanceCents, direction, submit }: Props) {
  const today = useBusinessDate();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(balanceCents);
  const [method, setMethod] = useState<PaymentFormInput['method']>('ACH');
  const [reference, setReference] = useState('');
  const [accountId, setAccountId] = useState('');
  const mutation = useFinanceMutation(submit);
  const over = amount > balanceCents;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={<>Open balance <Money cents={balanceCents} strong /></>}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={mutation.isPending} disabled={amount <= 0 || over}
            onClick={async () => {
              await mutation.mutateAsync({ date, amountCents: amount, method, reference: reference || null, accountId: accountId || null });
              onClose();
            }}>
            Record {direction === 'out' ? 'payment' : 'receipt'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" htmlFor="pay-date"><TextInput id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Amount" error={over ? 'More than the open balance' : undefined} htmlFor="pay-amt">
          <MoneyInput id="pay-amt" value={amount} onChange={setAmount} invalid={over} />
        </Field>
        <Field label="Method" htmlFor="pay-method">
          <SelectInput id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentFormInput['method'])}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m === 'ACH' ? 'ACH transfer' : humanize(m)}</option>)}
          </SelectInput>
        </Field>
        <Field label="Reference" htmlFor="pay-ref"><TextInput id="pay-ref" placeholder={method === 'CHECK' ? 'Check #' : 'Confirmation #'} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        <Field label={direction === 'out' ? 'Paid from' : 'Deposited to'} className="sm:col-span-2" htmlFor="pay-acct">
          <AccountSelect id="pay-acct" value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder="Business Checking (default)" filter={(a) => a.subtype === 'CASH'} />
        </Field>
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        {direction === 'out' ? 'Posts: debit Accounts Payable, credit cash.' : 'Posts: debit cash, credit Accounts Receivable. Revenue was already recognized when the invoice was issued.'}
      </p>
      <div className="mt-2"><MutationError error={mutation.error} /></div>
    </Dialog>
  );
}
