'use client';

import type { DeliveryNote, DeliveryNoteStatus } from '@/lib/types';
import DocumentsAdmin, { type DocumentsConfig } from '../components/DocumentsAdmin';
import { emptyCustomer, emptyLineItem } from '../components/DocumentForm';
import { Field, inputClass, StatCard } from '../components/ui';

const STATUSES: DeliveryNoteStatus[] = ['draft', 'dispatched', 'delivered', 'cancelled'];

const config: DocumentsConfig<DeliveryNote> = {
  noun: 'Delivery Note',
  plural: 'Delivery Notes',
  path: 'delivery-notes',
  idPrefix: 'dn',
  statuses: STATUSES,
  blank: () => ({
    id: '',
    number: '',
    status: 'draft',
    customer: emptyCustomer(),
    deliveryAddress: '',
    lineItems: [emptyLineItem()],
    subtotal: 0,
    taxRate: 0,
    taxAmount: 0,
    discount: 0,
    total: 0,
    currency: 'USD',
    notes: '',
    issueDate: new Date().toISOString().split('T')[0],
  }),
  primaryDate: (n) => n.issueDate,
  secondary: { header: 'Delivery', get: (n) => n.deliveryDate ?? '' },
  toPaper: (n) => ({ ...n, kind: 'delivery', secondaryDate: n.deliveryDate }),
  renderFields: (note, set) => (
    <>
      <Field label="Issue date">
        {(id) => <input id={id} type="date" value={note.issueDate} onChange={(e) => set({ issueDate: e.target.value })} className={inputClass} required />}
      </Field>
      <Field label="Expected delivery">
        {(id) => <input id={id} type="date" value={note.deliveryDate || ''} onChange={(e) => set({ deliveryDate: e.target.value })} className={inputClass} />}
      </Field>
      <Field label="Status">
        {(id) => (
          <select id={id} value={note.status} onChange={(e) => set({ status: e.target.value as DeliveryNoteStatus })} className={`${inputClass} capitalize`}>
            {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
          </select>
        )}
      </Field>
      <Field label="Invoice ref (optional)">
        {(id) => <input id={id} value={note.invoiceRef || ''} onChange={(e) => set({ invoiceRef: e.target.value })} className={inputClass} placeholder="INV-0001" />}
      </Field>
      <Field label="Delivery address" className="sm:col-span-2">
        {(id) => <textarea id={id} rows={2} value={note.deliveryAddress || ''} onChange={(e) => set({ deliveryAddress: e.target.value })} className={inputClass} />}
      </Field>
    </>
  ),
  stats: (notes) => (
    <>
      <StatCard label="Total notes">{notes.length}</StatCard>
      <StatCard label="Drafts">{notes.filter((n) => n.status === 'draft').length}</StatCard>
      <StatCard label="Dispatched">{notes.filter((n) => n.status === 'dispatched').length}</StatCard>
      <StatCard label="Delivered">{notes.filter((n) => n.status === 'delivered').length}</StatCard>
    </>
  ),
  csvColumns: [
    { header: 'Number', get: (n) => n.number },
    { header: 'Status', get: (n) => n.status },
    { header: 'Customer', get: (n) => n.customer.name },
    { header: 'Delivery Address', get: (n) => n.deliveryAddress || '' },
    { header: 'Issue Date', get: (n) => n.issueDate },
    { header: 'Delivery Date', get: (n) => n.deliveryDate || '' },
    { header: 'Invoice Ref', get: (n) => n.invoiceRef || '' },
    { header: 'Total', get: (n) => n.total.toFixed(2) },
    { header: 'Currency', get: (n) => n.currency },
  ],
};

export default function DeliveryNotesAdmin() {
  return <DocumentsAdmin config={config} />;
}
