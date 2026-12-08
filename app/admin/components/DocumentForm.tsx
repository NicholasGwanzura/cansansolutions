'use client';

import { useEffect, useState } from 'react';
import type { Client, CustomerInfo, LineItem, Product } from '@/lib/types';
import { Icon } from '@/components/icons';
import { adminFetch, errorMessage, responseError } from '@/lib/admin-api';
import { formatCurrency, round2 } from '@/lib/money';
import { Button, Card, Field, inputClass, sectionLabelClass } from './ui';

export function newLineId() {
  return `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function emptyCustomer(): CustomerInfo {
  return { name: '', email: '', phone: '', address: '', company: '' };
}

export function emptyLineItem(): LineItem {
  return { id: newLineId(), description: '', quantity: 1, unitPrice: 0, total: 0 };
}

export function customerFromClient(client: Client): CustomerInfo {
  return {
    name: client.name,
    email: client.email,
    phone: client.phone,
    address: client.address,
    company: client.company || '',
  };
}

/** First problem with the line items, or null when they are valid. */
export function lineItemsError(items: LineItem[]): string | null {
  if (items.length === 0) return 'Add at least one line item.';
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item.description.trim()) return `Line ${i + 1} needs a description.`;
    if (!Number.isFinite(item.quantity) || item.quantity <= 0)
      return `Line ${i + 1} needs a quantity greater than 0.`;
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0)
      return `Line ${i + 1} needs a valid price.`;
  }
  return null;
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className={sectionLabelClass}>{title}</h3>
        {action}
      </div>
      {children}
    </Card>
  );
}
export { Section as FormSection };

export function CustomerFields({
  value,
  onChange,
  onPickClient,
}: {
  value: CustomerInfo;
  onChange: (next: CustomerInfo) => void;
  onPickClient: () => void;
}) {
  return (
    <Section
      title="Customer"
      action={
        <Button variant="ghost" size="sm" onClick={onPickClient} className="-mr-2 text-red-600">
          Change client
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name">
          {(id) => (
            <input id={id} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} className={inputClass} required />
          )}
        </Field>
        <Field label="Email">
          {(id) => (
            <input id={id} type="email" inputMode="email" value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} className={inputClass} />
          )}
        </Field>
        <Field label="Phone">
          {(id) => (
            <input id={id} type="tel" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} className={inputClass} />
          )}
        </Field>
        <Field label="Company">
          {(id) => (
            <input id={id} value={value.company || ''} onChange={(e) => onChange({ ...value, company: e.target.value })} className={inputClass} />
          )}
        </Field>
        <Field label="Address" className="sm:col-span-2">
          {(id) => (
            <input id={id} value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} className={inputClass} />
          )}
        </Field>
      </div>
    </Section>
  );
}

type Draft = { quantity?: string; unitPrice?: string };

function parseDecimal(raw: string): number {
  const value = parseFloat(raw);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Line items. Cards below `sm` (description full width, qty/price/total in a
 * 3-column row), a compact row from `sm` up. Numeric fields keep their raw
 * text while typing so they can be emptied.
 */
export function LineItemsEditor({
  items,
  currency,
  products = [],
  onChange,
}: {
  items: LineItem[];
  currency: string;
  products?: Product[];
  onChange: (items: LineItem[]) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const patch = (id: string, changes: Partial<LineItem>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  const setDraft = (id: string, field: keyof Draft, raw: string | undefined) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], [field]: raw } }));

  const query = search.trim().toLowerCase();
  const matches = products
    .filter((p) => !query || p.name.toLowerCase().includes(query))
    .slice(0, 8);

  return (
    <Section
      title="Line items"
      action={
        <Button variant="ghost" size="sm" onClick={() => onChange([...items, emptyLineItem()])} className="-mr-2 text-red-600">
          + Add item
        </Button>
      }
    >
      <div className="space-y-3">
        {items.map((item, index) => {
          const draft = drafts[item.id] ?? {};
          const first = index === 0;
          const labelCls = `mb-1 block text-xs font-medium text-zinc-600 ${first ? '' : 'sm:sr-only'}`;
          return (
            <div key={item.id} className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mb-2 flex items-center justify-between sm:hidden">
                <span className="text-xs font-semibold text-zinc-500">Item {index + 1}</span>
                <button
                  type="button"
                  aria-label={`Remove item ${index + 1}`}
                  onClick={() => items.length > 1 && onChange(items.filter((i) => i.id !== item.id))}
                  disabled={items.length <= 1}
                  className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-30"
                >
                  <Icon name="xMark" className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_6rem_2.75rem] sm:items-end">
                <div className="col-span-3 sm:col-span-1">
                  <label htmlFor={`${item.id}-desc`} className={labelCls}>Description</label>
                  <div className="flex gap-1">
                    {products.length > 0 ? (
                      <button
                        type="button"
                        aria-label="Pick from product catalog"
                        onClick={() => {
                          setPickerFor(pickerFor === item.id ? null : item.id);
                          setSearch('');
                        }}
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 sm:h-10 ${pickerFor === item.id ? 'border-red-400 bg-red-50 text-red-600' : 'border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50'}`}
                      >
                        <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
                      </button>
                    ) : null}
                    <input
                      id={`${item.id}-desc`}
                      value={item.description}
                      onChange={(e) => patch(item.id, { description: e.target.value })}
                      className={inputClass}
                      placeholder="Item description"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor={`${item.id}-qty`} className={labelCls}>Qty</label>
                  <input
                    id={`${item.id}-qty`}
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    value={draft.quantity ?? String(item.quantity)}
                    onChange={(e) => {
                      setDraft(item.id, 'quantity', e.target.value);
                      patch(item.id, { quantity: parseDecimal(e.target.value) });
                    }}
                    onBlur={() => setDraft(item.id, 'quantity', undefined)}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor={`${item.id}-price`} className={labelCls}>Price</label>
                  <input
                    id={`${item.id}-price`}
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    value={draft.unitPrice ?? String(item.unitPrice)}
                    onChange={(e) => {
                      setDraft(item.id, 'unitPrice', e.target.value);
                      patch(item.id, { unitPrice: parseDecimal(e.target.value) });
                    }}
                    onBlur={() => setDraft(item.id, 'unitPrice', undefined)}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div className="text-right">
                  <span className={labelCls}>Total</span>
                  <p className="py-2.5 text-sm font-semibold text-zinc-900 tabular-nums sm:py-2">
                    {formatCurrency(round2(item.quantity * item.unitPrice), currency)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove item ${index + 1}`}
                  onClick={() => items.length > 1 && onChange(items.filter((i) => i.id !== item.id))}
                  disabled={items.length <= 1}
                  className="hidden h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-30 sm:inline-flex"
                >
                  <Icon name="xMark" className="h-4 w-4" />
                </button>
              </div>

              {pickerFor === item.id ? (
                <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2">
                  <input
                    autoFocus
                    aria-label="Search products"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setPickerFor(null);
                      }
                    }}
                    className={`${inputClass} mb-2`}
                    placeholder="Type to search products…"
                  />
                  <div className="max-h-52 space-y-1 overflow-y-auto">
                    {matches.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          patch(item.id, { description: product.name, unitPrice: product.price });
                          setPickerFor(null);
                          setSearch('');
                        }}
                        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg bg-white px-3 text-left text-sm transition-colors duration-150 hover:bg-red-600 hover:text-white"
                      >
                        <span className="truncate font-medium">{product.name}</span>
                        <span className="shrink-0 text-xs opacity-70 tabular-nums">{formatCurrency(product.price, product.currency)}</span>
                      </button>
                    ))}
                    {matches.length === 0 ? <p className="px-3 py-2 text-xs text-zinc-500">No products found</p> : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export type TotalsValue = {
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discount: number;
  total: number;
};

/** Tax and discount inputs plus a large grand total. */
export function TotalsPanel({
  currency,
  value,
  onChange,
}: {
  currency: string;
  value: TotalsValue;
  onChange: (changes: { taxRate?: number; discount?: number }) => void;
}) {
  const [taxDraft, setTaxDraft] = useState<string | undefined>();
  const [discountDraft, setDiscountDraft] = useState<string | undefined>();
  const [capped, setCapped] = useState(false);
  const money = (amount: number) => formatCurrency(amount, currency);

  return (
    <Card className="space-y-2 p-4 sm:p-5">
      <div className="flex justify-between text-sm">
        <span className="text-zinc-600">Subtotal</span>
        <span className="font-medium tabular-nums">{money(value.subtotal)}</span>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <label htmlFor="doc-tax-rate" className="text-zinc-600">Tax rate (%)</label>
        <input
          id="doc-tax-rate"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={taxDraft ?? String(value.taxRate)}
          onChange={(e) => {
            setTaxDraft(e.target.value);
            onChange({ taxRate: parseDecimal(e.target.value) });
          }}
          onBlur={() => setTaxDraft(undefined)}
          className={`${inputClass} w-24 text-right tabular-nums`}
        />
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-zinc-600">Tax</span>
        <span className="tabular-nums">{money(value.taxAmount)}</span>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <label htmlFor="doc-discount" className="text-zinc-600">Discount</label>
        <input
          id="doc-discount"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={discountDraft ?? String(value.discount)}
          onChange={(e) => {
            const parsed = parseDecimal(e.target.value);
            if (parsed > value.subtotal) {
              setCapped(true);
              setDiscountDraft(String(value.subtotal));
              onChange({ discount: value.subtotal });
            } else {
              setCapped(false);
              setDiscountDraft(e.target.value);
              onChange({ discount: parsed });
            }
          }}
          onBlur={() => setDiscountDraft(undefined)}
          className={`${inputClass} w-28 text-right tabular-nums`}
        />
      </div>
      {capped && value.discount >= value.subtotal ? (
        <p role="alert" className="text-xs text-amber-700">
          Discount can&apos;t be more than the subtotal ({money(value.subtotal)}), so it was capped.
        </p>
      ) : null}
      <hr className="border-zinc-200" />
      <div className="flex items-baseline justify-between">
        <span className={sectionLabelClass}>Total</span>
        <span className="text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">{money(value.total)}</span>
      </div>
    </Card>
  );
}

const AVATAR_COLORS = ['bg-red-500', 'bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-orange-500', 'bg-teal-500', 'bg-pink-500', 'bg-indigo-500'];

function avatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

/** Pick an existing client or quick-create one. */
export function ClientPickerModal({
  clients,
  onClose,
  onSelect,
  onCreated,
  onSkip,
  onError,
}: {
  clients: Client[];
  onClose: () => void;
  onSelect: (client: Client) => void;
  onCreated: (client: Client) => void;
  /** Shown as "Continue without selecting a client" when provided. */
  onSkip?: () => void;
  onError: (message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({ name: '', company: '', email: '', phone: '', address: '' });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const q = search.trim().toLowerCase();
  const visible = clients.filter(
    (c) => !q || c.name.toLowerCase().includes(q) || (c.company || '').toLowerCase().includes(q) || c.email.toLowerCase().includes(q),
  );

  const create = async () => {
    if (!draft.name.trim()) return;
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (!res.ok) {
        onError(await responseError(res, 'Could not create the client.'));
        return;
      }
      const saved = (await res.json()) as Client;
      onCreated(saved);
      onSelect(saved);
    } catch (error) {
      onError(errorMessage(error, 'Could not create the client.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Select a client"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 py-1 pr-2 pl-5">
          <h3 className="text-base font-semibold text-zinc-900">{creating ? 'New client' : 'Select a client'}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <Icon name="xMark" className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {!creating ? (
            <>
              <input autoFocus aria-label="Search clients" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search clients…" className={inputClass} />
              <div className="space-y-2">
                {visible.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelect(c)}
                    className="flex min-h-11 w-full items-start gap-3 rounded-xl border border-zinc-200 p-3 text-left transition-colors duration-150 hover:bg-zinc-50"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${avatarColor(c.name)}`}>
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-900">{c.name}</span>
                      <span className="block truncate text-xs text-zinc-500">{[c.company, c.email].filter(Boolean).join(' · ')}</span>
                      {c.phone ? <span className="block text-xs text-zinc-500">{c.phone}</span> : null}
                    </span>
                  </button>
                ))}
                {visible.length === 0 ? <p className="py-4 text-center text-sm text-zinc-500">{clients.length === 0 ? 'No clients yet' : 'No matching clients'}</p> : null}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {(
                [
                  ['name', 'Name *'],
                  ['company', 'Company'],
                  ['email', 'Email'],
                  ['phone', 'Phone'],
                  ['address', 'Address'],
                ] as const
              ).map(([key, label]) => (
                <input
                  key={key}
                  aria-label={label}
                  value={draft[key]}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  placeholder={label}
                  className={inputClass}
                />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-zinc-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {creating ? (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setCreating(false)} className="flex-1">Back</Button>
              <Button variant="accent" onClick={create} disabled={saving || !draft.name.trim()} className="flex-[2]">
                {saving ? 'Saving…' : 'Create & select'}
              </Button>
            </div>
          ) : (
            <>
              <Button variant="accent" onClick={() => setCreating(true)} className="w-full">+ Create new client</Button>
              {onSkip ? (
                <Button variant="ghost" onClick={onSkip} className="w-full text-zinc-500">Continue without selecting a client</Button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
