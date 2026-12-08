'use client';

import type { Quote, QuoteStatus } from '@/lib/types';
import { adminFetch, errorMessage, responseError } from '@/lib/admin-api';
import { formatCurrency, sumByCurrency } from '@/lib/money';
import DocumentsAdmin, { type DocumentsConfig } from '../components/DocumentsAdmin';
import { emptyCustomer, emptyLineItem } from '../components/DocumentForm';
import { Field, inputClass, MoneyLines, StatCard } from '../components/ui';

const STATUSES: QuoteStatus[] = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

const iso = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86400000).toISOString().split('T')[0];

const config: DocumentsConfig<Quote> = {
  noun: 'Quote',
  plural: 'Quotes',
  path: 'quotes',
  idPrefix: 'quo',
  statuses: STATUSES,
  emailType: 'Quote',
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
    validUntil: iso(30),
  }),
  primaryDate: (q) => q.issueDate,
  secondary: { header: 'Valid until', get: (q) => q.validUntil },
  toPaper: (q) => ({ ...q, kind: 'quote', secondaryDate: q.validUntil }),
  validate: (q) => (q.validUntil < q.issueDate ? 'Valid until must be on or after the issue date.' : null),
  extraActions: (quote, ctx) => [
    {
      label: 'Convert to invoice',
      onClick: () =>
        void ctx.guard(async () => {
          try {
            const res = await adminFetch(`/api/admin/quotes/${quote.id}/convert`, { method: 'POST' });
            if (!res.ok) {
              ctx.notify(await responseError(res, "Couldn't convert the quote to an invoice."));
              return;
            }
            window.location.assign('/admin/invoices');
          } catch (error) {
            ctx.notify(errorMessage(error, "Couldn't convert the quote to an invoice."));
          }
        }),
    },
  ],
  renderFields: (quote, set) => (
    <>
      <Field label="Issue date">
        {(id) => <input id={id} type="date" value={quote.issueDate} onChange={(e) => set({ issueDate: e.target.value })} className={inputClass} required />}
      </Field>
      <Field label="Valid until">
        {(id) => <input id={id} type="date" value={quote.validUntil} onChange={(e) => set({ validUntil: e.target.value })} className={inputClass} required />}
      </Field>
      <Field label="Status">
        {(id) => (
          <select id={id} value={quote.status} onChange={(e) => set({ status: e.target.value as QuoteStatus })} className={inputClass}>
            {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
          </select>
        )}
      </Field>
    </>
  ),
  stats: (quotes) => {
    const accepted = quotes.filter((q) => q.status === 'accepted');
    return (
      <>
        <StatCard label="Total quotes">{quotes.length}</StatCard>
        <StatCard label="Accepted" hint={`${accepted.length} quotes`}>
          <MoneyLines entries={sumByCurrency(accepted, (q) => q.currency, (q) => q.total)} format={formatCurrency} />
        </StatCard>
        <StatCard label="Pending">{quotes.filter((q) => ['draft', 'sent'].includes(q.status)).length}</StatCard>
        <StatCard label="Rejected / expired">
          {quotes.filter((q) => ['rejected', 'expired'].includes(q.status)).length}
        </StatCard>
      </>
    );
  },
  csvColumns: [
    { header: 'Number', get: (q) => q.number },
    { header: 'Status', get: (q) => q.status },
    { header: 'Customer', get: (q) => q.customer.name },
    { header: 'Company', get: (q) => q.customer.company || '' },
    { header: 'Email', get: (q) => q.customer.email },
    { header: 'Issue Date', get: (q) => q.issueDate },
    { header: 'Valid Until', get: (q) => q.validUntil },
    { header: 'Subtotal', get: (q) => q.subtotal.toFixed(2) },
    { header: 'Tax', get: (q) => q.taxAmount.toFixed(2) },
    { header: 'Discount', get: (q) => q.discount.toFixed(2) },
    { header: 'Total', get: (q) => q.total.toFixed(2) },
    { header: 'Currency', get: (q) => q.currency },
  ],
};

export default function QuotesAdmin() {
  return <DocumentsAdmin config={config} />;
}
