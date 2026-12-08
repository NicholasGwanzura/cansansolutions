'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Product, Client, LineItem, CustomerInfo, PaymentMethod, Invoice, Receipt } from '@/lib/types';
import { CURRENCIES } from '@/lib/currencies';
import { adminFetch, errorMessage, responseError } from '@/lib/admin-api';
import { computeTotals, formatCurrency, round2 } from '@/lib/money';
import AdminLayout from '../components/AdminLayout';
import { Icon } from '@/components/icons';
import { Notice } from '../components/ui';

const WALK_IN: CustomerInfo = { name: 'Walk-in Customer', email: '', phone: '', address: '' };
const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'bank_transfer', 'mobile_money', 'other'];
const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
  mobile_money: 'Mobile Money',
  other: 'Other',
};

const fmt = formatCurrency;

function newLineId() {
  return `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

type SaleResult = { invoice: Invoice; receipt: Receipt };

function POS() {
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<LineItem[]>([]);
  const [client, setClient] = useState<Client | null>(null);
  const [taxRate, setTaxRate] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [currency, setCurrency] = useState('USD');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [clientPicker, setClientPicker] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState('');
  const dismissMessage = useCallback(() => setMessage(''), []);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [lastSale, setLastSale] = useState<SaleResult | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    fetch('/api/products').then((r) => r.ok ? r.json() : []).then(setProducts).catch(() => setMessage("Couldn't load products. Check your connection."));
    adminFetch('/api/admin/clients').then((r) => r.ok ? r.json() : []).then(setClients).catch(() => {});
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const available = products.filter((p) => p.inStock !== false);
    if (!q) return available.slice(0, 48);
    return available.filter((p) =>
      p.name.toLowerCase().includes(q)
      || (p.category || '').toLowerCase().includes(q)
      || (p.tags || []).some((t) => t.toLowerCase().includes(q)),
    ).slice(0, 48);
  }, [products, search]);

  const totals = computeTotals(cart.map((li) => li.total), taxRate, Math.min(discount, round2(cart.reduce((s, li) => s + li.total, 0))));
  const { subtotal, total } = totals;
  const discountCapped = discount > subtotal;

  const addToCart = (p: Product) => {
    setCart((prev) => {
      const existing = prev.find((li) => li.description === p.name && li.unitPrice === p.price);
      if (existing) {
        return prev.map((li) =>
          li.id === existing.id
            ? { ...li, quantity: li.quantity + 1, total: round2((li.quantity + 1) * li.unitPrice) }
            : li,
        );
      }
      return [...prev, { id: newLineId(), description: p.name, quantity: 1, unitPrice: p.price, total: round2(p.price) }];
    });
    if (currency !== p.currency) setCurrency(p.currency);
  };

  const updateQty = (id: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((li) => li.id !== id));
      return;
    }
    setCart((prev) => prev.map((li) => (li.id === id ? { ...li, quantity: qty, total: round2(qty * li.unitPrice) } : li)));
  };

  const updatePrice = (id: string, price: number) => {
    setCart((prev) => prev.map((li) => (li.id === id ? { ...li, unitPrice: price, total: round2(li.quantity * price) } : li)));
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((li) => li.id !== id));
  };

  const clearSale = () => {
    setQtyDrafts({});
    setCart([]);
    setDiscount(0);
    setClient(null);
    setMessage('');
    setLastSale(null);
    setSearch('');
  };

  const completeSale = async () => {
    if (cart.length === 0) return;
    if (cart.some((li) => !(li.quantity > 0))) {
      setMessage('Every item needs a quantity greater than 0.');
      return;
    }
    setPosting(true);
    setMessage('');
    try {
      const customer: CustomerInfo = client
        ? { name: client.name, email: client.email, phone: client.phone, address: client.address, company: client.company || '' }
        : WALK_IN;
      // One request creates the paid invoice and its receipt in a single
      // database transaction, so a failure never leaves half a sale behind.
      const res = await adminFetch('/api/admin/pos/sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer, lineItems: cart, taxRate, discount: Math.min(discount, subtotal), currency, paymentMethod }),
      });
      if (!res.ok) {
        setMessage(await responseError(res, 'The sale could not be completed. Nothing was saved.'));
        return;
      }
      setLastSale((await res.json()) as SaleResult);
      setCart([]);
      setDiscount(0);
    } catch (error) {
      setMessage(errorMessage(error, 'The sale could not be completed. Check your connection; nothing was saved.'));
    } finally {
      setPosting(false);
    }
  };

  const downloadLastReceipt = async () => {
    if (!lastSale) return;
    setDownloading(true);
    try {
      const { downloadServerPdf } = await import('@/lib/pdf');
      await downloadServerPdf(
        `/api/admin/receipts/${encodeURIComponent(lastSale.receipt.id)}/pdf?download=1`,
        `${lastSale.receipt.number}.pdf`,
      );
    } catch (error) {
      setMessage(errorMessage(error, 'Failed to generate the receipt PDF'));
    } finally {
      setDownloading(false);
    }
  };

  const visibleClients = clients.filter((c) => {
    if (!clientSearch) return true;
    const q = clientSearch.toLowerCase();
    return c.name.toLowerCase().includes(q) || (c.company || '').toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  return (
    <AdminLayout>
      <main className="flex flex-col pb-24 lg:h-[calc(100dvh-3.5rem)] lg:flex-row lg:pb-0">
        <Notice message={message} onDismiss={dismissMessage} />
        {/* Product catalog */}
        <section className="flex flex-col border-b border-zinc-200 bg-zinc-50 lg:min-h-0 lg:flex-1 lg:border-b-0 lg:border-r">
          <div className="border-b border-zinc-200 bg-white p-4">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-950">Point of Sale</h1>
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, category, or tag…"
              className="mt-3 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
          <div className="p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {filteredProducts.length === 0 ? (
              <p className="text-center text-sm text-zinc-400 py-12">
                {search ? 'No products match that search.' : 'No products available.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className="group flex flex-col rounded-lg border border-zinc-200 bg-white p-3 text-left shadow-sm transition hover:border-red-400 hover:shadow-md"
                  >
                    <p className="line-clamp-2 text-sm font-semibold text-zinc-900">{p.name}</p>
                    {p.category && <p className="mt-0.5 text-xs uppercase tracking-wide text-zinc-400">{p.category}</p>}
                    <p className="mt-auto pt-3 text-base font-bold text-red-600">{fmt(p.price, p.currency)}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Cart */}
        <aside id="pos-cart" className="flex w-full scroll-mt-16 flex-col bg-white lg:w-[400px] xl:w-[440px]">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">Current Sale</p>
              <button
                type="button"
                onClick={() => { setClientPicker(true); setClientSearch(''); }}
                className="text-sm font-semibold text-zinc-900 hover:text-red-600"
              >
                {client ? client.name : 'Walk-in Customer'} <span className="text-xs text-zinc-400">(change)</span>
              </button>
            </div>
            {cart.length > 0 && (
              <button onClick={clearSale} className="min-h-11 px-2 text-sm text-zinc-500 hover:text-red-600">Clear</button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-3">
            {lastSale ? (
              <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-green-700">Sale Complete</p>
                <p className="mt-1 text-lg font-bold text-green-900">{lastSale.receipt.number}</p>
                <p className="text-sm text-green-800">{fmt(lastSale.receipt.total, lastSale.receipt.currency)} · {PAYMENT_LABELS[lastSale.receipt.paymentMethod]}</p>
                <div className="mt-4 space-y-2">
                  <button
                    onClick={downloadLastReceipt}
                    disabled={downloading}
                    className="w-full rounded-button bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-60"
                  >
                    {downloading ? 'Generating…' : 'Download Receipt PDF'}
                  </button>
                  <button
                    onClick={clearSale}
                    className="w-full rounded-button border border-zinc-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    New Sale
                  </button>
                  <Link
                    href="/admin/invoices"
                    className="block text-center text-xs text-zinc-500 hover:text-zinc-700"
                  >
                    Invoice {lastSale.invoice.number} →
                  </Link>
                </div>
              </div>
            ) : cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-zinc-400">
                <svg width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
                </svg>
                <p className="mt-3 text-sm">Click products to start a sale.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map((li) => (
                  <div key={li.id} className="rounded-lg border border-zinc-100 bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex-1 text-sm font-medium text-zinc-900">{li.description}</p>
                      <button onClick={() => removeItem(li.id)} className="-m-2 inline-flex h-11 w-11 items-center justify-center text-zinc-400 hover:text-red-500" aria-label={`Remove ${li.description}`}><Icon name="xMark" className="h-4 w-4" /></button>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-lg border border-zinc-200">
                        <button onClick={() => updateQty(li.id, li.quantity - 1)} aria-label="Decrease quantity" className="h-11 w-11 text-zinc-500 hover:bg-zinc-50 lg:h-9 lg:w-9">−</button>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          inputMode="decimal"
                          aria-label={`Quantity for ${li.description}`}
                          value={qtyDrafts[li.id] ?? String(li.quantity)}
                          onChange={(e) => {
                            setQtyDrafts((prev) => ({ ...prev, [li.id]: e.target.value }));
                            const n = parseFloat(e.target.value);
                            setCart((prev) => prev.map((x) => (x.id === li.id ? { ...x, quantity: Number.isFinite(n) ? n : 0, total: round2((Number.isFinite(n) ? n : 0) * x.unitPrice) } : x)));
                          }}
                          onBlur={() =>
                            setQtyDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== li.id)))
                          }
                          className="h-11 w-14 border-x border-zinc-200 text-center text-sm focus:outline-none lg:h-9"
                        />
                        <button onClick={() => updateQty(li.id, li.quantity + 1)} aria-label="Increase quantity" className="h-11 w-11 text-zinc-500 hover:bg-zinc-50 lg:h-9 lg:w-9">+</button>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={li.unitPrice}
                        inputMode="decimal"
                        aria-label={`Price for ${li.description}`}
                        onChange={(e) => updatePrice(li.id, parseFloat(e.target.value) || 0)}
                        className="h-11 w-24 rounded-lg lg:h-9 border border-zinc-200 px-2 py-1 text-right text-sm focus:outline-none focus:ring-1 focus:ring-red-500"
                      />
                      <p className="w-24 text-right text-sm font-semibold text-zinc-900">{fmt(li.total, currency)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer / Totals */}
          {!lastSale && (
            <div className="border-t border-zinc-200 bg-zinc-50 p-5 space-y-3">
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-zinc-500">
                  <span>Subtotal</span>
                  <span>{fmt(subtotal, currency)}</span>
                </div>
                <div className="flex items-center justify-between text-zinc-500">
                  <span>Tax (%)</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    aria-label="Tax rate percent"
                    value={taxRate}
                    onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                    className="h-11 w-20 rounded-lg border border-zinc-200 bg-white px-2 text-right text-sm lg:h-9"
                  />
                </div>
                <div className="flex items-center justify-between text-zinc-500">
                  <span>Discount</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    aria-label="Discount"
                    value={discount}
                    onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="h-11 w-24 rounded-lg border border-zinc-200 bg-white px-2 text-right text-sm lg:h-9"
                  />
                </div>
                {discountCapped ? <p className="text-xs text-amber-700">Discount is capped at the subtotal.</p> : null}
                <div className="flex items-center justify-between pt-1 border-t border-zinc-200">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Total</span>
                  <span className="text-xl font-bold text-zinc-900">{fmt(total, currency)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABELS[m]}</option>)}
                </select>
              </div>

              <button
                onClick={completeSale}
                disabled={cart.length === 0 || posting}
                className="w-full rounded-button bg-red-600 px-4 py-3 text-sm font-bold uppercase tracking-wider text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700 disabled:opacity-50 disabled:shadow-none"
              >
                {posting ? 'Processing…' : `Complete Sale · ${fmt(total, currency)}`}
              </button>
            </div>
          )}
        </aside>

        {/* Client picker modal */}
        {clientPicker && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div role="dialog" aria-modal="true" aria-label="Select customer" className="flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
                <h3 className="font-semibold text-zinc-900">Select Customer</h3>
                <button aria-label="Close" onClick={() => setClientPicker(false)} className="-mr-2 inline-flex h-11 w-11 items-center justify-center text-zinc-500 hover:text-zinc-700"><Icon name="xMark" className="h-4 w-4" /></button>
              </div>
              <div className="p-4 space-y-3 flex-1 overflow-y-auto">
                <input
                  autoFocus
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search clients…"
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <button
                  onClick={() => { setClient(null); setClientPicker(false); }}
                  className="flex w-full items-center gap-3 rounded-lg border border-zinc-100 p-3 text-left hover:bg-zinc-50"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-white text-sm font-bold">W</div>
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">Walk-In Customer</p>
                    <p className="text-xs text-zinc-500">No Record Kept</p>
                  </div>
                </button>
                {visibleClients.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => { setClient(c); setClientPicker(false); }}
                    className="flex w-full items-center gap-3 rounded-lg border border-zinc-100 p-3 text-left hover:bg-zinc-50"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-500 text-white text-sm font-bold">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-900">{c.name}</p>
                      <p className="truncate text-xs text-zinc-500">{[c.company, c.email].filter(Boolean).join(' · ')}</p>
                    </div>
                  </button>
                ))}
                {visibleClients.length === 0 && <p className="text-center text-sm text-zinc-400 py-4">No matching clients.</p>}
              </div>
            </div>
          </div>
        )}

        {/* Mobile: the cart sits below the catalog, so keep the running total in reach. */}
        {cart.length > 0 && !lastSale ? (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
            <button
              type="button"
              onClick={() => document.getElementById('pos-cart')?.scrollIntoView({ behavior: 'smooth' })}
              className="flex w-full items-center justify-between rounded-button bg-red-600 px-4 py-3 text-sm font-semibold text-white"
            >
              <span>
                Review sale · {cart.reduce((n, li) => n + li.quantity, 0)} item
                {cart.reduce((n, li) => n + li.quantity, 0) === 1 ? '' : 's'}
              </span>
              <span>{fmt(total, currency)}</span>
            </button>
          </div>
        ) : null}
      </main>
    </AdminLayout>
  );
}

export default function POSPage() {
  return <POS />;
}
