'use client';

import type { Invoice, InvoiceStatus } from '@/lib/types';
import { formatCurrency, sumByCurrency } from '@/lib/money';
import DocumentsAdmin, { type DocumentsConfig } from '../components/DocumentsAdmin';
import { emptyCustomer, emptyLineItem } from '../components/DocumentForm';
import { Field, inputClass, MoneyLines, StatCard } from '../components/ui';

const STATUSES: InvoiceStatus[] = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];

const iso = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86400000).toISOString().split('T')[0];

const config: DocumentsConfig<Invoice> = {
  noun: 'Invoice',
  plural: 'Invoices',
  path: 'invoices',
  idPrefix: 'inv',
  statuses: STATUSES,
  emailType: 'Invoice',
  bankDetails: true,
  blank: () => ({
    id: '',
    number: '',
    status: 'draft',
    customer: emptyCustomer(),
    lineItems: [emptyLineItem()],
    subtotal: 0,
    taxRate: 0,
    taxAmount: 0,
    discount: 0,
    total: 0,
    currency: 'USD',
    notes: '',
    issueDate: iso(),
    dueDate: iso(30),
  }),
  primaryDate: (inv) => inv.issueDate,
  secondary: { header: 'Due date', get: (inv) => inv.dueDate },
  toPaper: (inv) => ({ ...inv, kind: 'invoice', secondaryDate: inv.dueDate }),
  lockedReason: (inv) =>
    inv.status === 'paid' || inv.status === 'cancelled'
      ? `This invoice is ${inv.status}. Items, totals and currency are locked; you can still change its status or notes.`
      : null,
  deleteWarning: (inv) =>
    inv.status === 'paid'
      ? `Invoice ${inv.number} is PAID. Deleting it removes the payment record from your books and can't be undone. Any receipt for it will remain.`
      : null,
  validate: (inv) => (inv.dueDate < inv.issueDate ? 'Due date must be on or after the issue date.' : null),
  renderFields: (inv, set) => (
    <>
      <Field label="Issue date">
        {(id) => <input id={id} type="date" value={inv.issueDate} onChange={(e) => set({ issueDate: e.target.value })} className={inputClass} required />}
      </Field>
      <Field label="Due date">
        {(id) => <input id={id} type="date" value={inv.dueDate} onChange={(e) => set({ dueDate: e.target.value })} className={inputClass} required />}
      </Field>
      <Field label="Status">
        {(id) => (
          <select id={id} value={inv.status} onChange={(e) => set({ status: e.target.value as InvoiceStatus })} className={inputClass}>
            {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
          </select>
        )}
      </Field>
    </>
  ),
  stats: (invoices) => {
    const paid = invoices.filter((i) => i.status === 'paid');
    const outstanding = invoices.filter((i) => ['draft', 'sent', 'overdue'].includes(i.status));
    return (
      <>
        <StatCard label="Total invoices">{invoices.length}</StatCard>
        <StatCard label="Total paid" hint={`${paid.length} invoices`}>
          <MoneyLines entries={sumByCurrency(paid, (i) => i.currency, (i) => i.total)} format={formatCurrency} />
        </StatCard>
        <StatCard label="Outstanding" hint="Draft, sent and overdue">
          <MoneyLines entries={sumByCurrency(outstanding, (i) => i.currency, (i) => i.total)} format={formatCurrency} />
        </StatCard>
        <StatCard label="Overdue">
          <span className="text-red-600">{invoices.filter((i) => i.status === 'overdue').length}</span>
        </StatCard>
      </>
    );
  },
  csvColumns: [
    { header: 'Number', get: (i) => i.number },
    { header: 'Status', get: (i) => i.status },
    { header: 'Customer', get: (i) => i.customer.name },
    { header: 'Company', get: (i) => i.customer.company || '' },
    { header: 'Email', get: (i) => i.customer.email },
    { header: 'Issue Date', get: (i) => i.issueDate },
    { header: 'Due Date', get: (i) => i.dueDate },
    { header: 'Subtotal', get: (i) => i.subtotal.toFixed(2) },
    { header: 'Tax', get: (i) => i.taxAmount.toFixed(2) },
    { header: 'Discount', get: (i) => i.discount.toFixed(2) },
    { header: 'Total', get: (i) => i.total.toFixed(2) },
    { header: 'Currency', get: (i) => i.currency },
  ],
};

export default function InvoicesAdmin() {
  return <DocumentsAdmin config={config} />;
}
