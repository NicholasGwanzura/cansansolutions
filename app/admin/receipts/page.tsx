'use client';

import type { PaymentMethod, Receipt } from '@/lib/types';
import { formatCurrency, sumByCurrency } from '@/lib/money';
import DocumentsAdmin, { type DocumentsConfig } from '../components/DocumentsAdmin';
import { emptyCustomer, emptyLineItem } from '../components/DocumentForm';
import { Field, inputClass, MoneyLines, StatCard } from '../components/ui';

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'mobile_money', label: 'Mobile Money' },
  { value: 'other', label: 'Other' },
];

const paymentLabel = (method: PaymentMethod) =>
  PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;

const config: DocumentsConfig<Receipt> = {
  noun: 'Receipt',
  plural: 'Receipts',
  path: 'receipts',
  idPrefix: 'rec',
  emailType: 'Receipt',
  blank: () => ({
    id: '',
    number: '',
    customer: emptyCustomer(),
    lineItems: [emptyLineItem()],
    subtotal: 0,
    taxRate: 0,
    taxAmount: 0,
    discount: 0,
    total: 0,
    currency: 'USD',
    paymentMethod: 'cash',
    notes: '',
    paidAt: new Date().toISOString().split('T')[0],
  }),
  primaryDate: (r) => r.paidAt,
  toPaper: (r) => ({
    ...r,
    kind: 'receipt',
    status: 'paid',
    issueDate: r.paidAt,
    paymentMethod: paymentLabel(r.paymentMethod),
  }),
  badge: (r) => ({ status: 'paid', label: paymentLabel(r.paymentMethod) }),
  renderFields: (receipt, set) => (
    <>
      <Field label="Paid on">
        {(id) => <input id={id} type="date" value={receipt.paidAt} onChange={(e) => set({ paidAt: e.target.value })} className={inputClass} required />}
      </Field>
      <Field label="Payment method">
        {(id) => (
          <select id={id} value={receipt.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value as PaymentMethod })} className={inputClass}>
            {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        )}
      </Field>
      <Field label="Invoice ref (optional)">
        {(id) => <input id={id} value={receipt.invoiceId || ''} onChange={(e) => set({ invoiceId: e.target.value })} className={inputClass} placeholder="INV-0001" />}
      </Field>
    </>
  ),
  stats: (receipts) => (
    <>
      <StatCard label="Total receipts">{receipts.length}</StatCard>
      <StatCard label="Total received">
        <MoneyLines entries={sumByCurrency(receipts, (r) => r.currency, (r) => r.total)} format={formatCurrency} />
      </StatCard>
      <StatCard label="Cash payments">{receipts.filter((r) => r.paymentMethod === 'cash').length}</StatCard>
      <StatCard label="Card payments">{receipts.filter((r) => r.paymentMethod === 'card').length}</StatCard>
    </>
  ),
  csvColumns: [
    { header: 'Number', get: (r) => r.number },
    { header: 'Customer', get: (r) => r.customer.name },
    { header: 'Email', get: (r) => r.customer.email },
    { header: 'Paid At', get: (r) => r.paidAt },
    { header: 'Payment Method', get: (r) => r.paymentMethod },
    { header: 'Subtotal', get: (r) => r.subtotal.toFixed(2) },
    { header: 'Tax', get: (r) => r.taxAmount.toFixed(2) },
    { header: 'Discount', get: (r) => r.discount.toFixed(2) },
    { header: 'Total', get: (r) => r.total.toFixed(2) },
    { header: 'Currency', get: (r) => r.currency },
  ],
};

export default function ReceiptsAdmin() {
  return <DocumentsAdmin config={config} />;
}
