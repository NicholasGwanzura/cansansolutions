'use client';

import type { BankAccount, CompanyProfile, CustomerInfo, LineItem } from '@/lib/types';
import { formatCurrency } from '@/lib/money';
import { formatDate as fmtDate } from '@/lib/format-date';
import { Badge } from './ui';

export type PaperKind = 'invoice' | 'quote' | 'receipt' | 'delivery';

export type PaperData = {
  kind: PaperKind;
  number: string;
  status: string;
  customer: CustomerInfo;
  lineItems: LineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discount: number;
  total: number;
  currency: string;
  notes?: string;
  /** Issue date (paid date for receipts). */
  issueDate: string;
  /** Due date (invoice), valid-until (quote), delivery date (delivery note). */
  secondaryDate?: string;
  paymentMethod?: string;
  deliveryAddress?: string;
  invoiceRef?: string;
  bankAccounts?: BankAccount[] | null;
};

const TITLES: Record<PaperKind, string> = {
  invoice: 'Invoice',
  quote: 'Quotation',
  receipt: 'Receipt',
  delivery: 'Delivery Note',
};

const label = 'text-xs font-semibold uppercase tracking-wide text-zinc-500';

/** HTML "paper" that mirrors the server PDF layout. */
export default function DocumentPaper({ data, company }: { data: PaperData; company: CompanyProfile | null }) {
  const money = (n: number) => formatCurrency(n, data.currency);
  const isDelivery = data.kind === 'delivery';
  const banks = data.kind === 'invoice' || data.kind === 'quote' ? (data.bankAccounts ?? company?.bankAccounts ?? []) : [];
  const registration = [
    company?.tinNumber && `TIN ${company.tinNumber}`,
    company?.vatNumber && `VAT ${company.vatNumber}`,
    company?.vendorNumber && `Vendor ${company.vendorNumber}`,
  ].filter(Boolean);
  const address = [company?.addressLine1, company?.addressLine2, [company?.city, company?.country].filter(Boolean).join(', ')].filter(Boolean);

  const details: Array<[string, string]> =
    data.kind === 'receipt'
      ? [['Paid on', fmtDate(data.issueDate)], ['Payment method', data.paymentMethod ?? ''], ['Currency', data.currency]]
      : data.kind === 'delivery'
        ? [['Issue date', fmtDate(data.issueDate)], ['Delivery date', fmtDate(data.secondaryDate)], ['Invoice ref', data.invoiceRef ?? '']]
        : [
            ['Issue date', fmtDate(data.issueDate)],
            [data.kind === 'invoice' ? 'Due date' : 'Valid until', fmtDate(data.secondaryDate)],
            ['Currency', data.currency],
          ];

  return (
    <div id="document-print" className="p-5 text-zinc-900 sm:p-10 print:p-0">
      <div className="-mx-5 -mt-5 mb-6 h-1.5 bg-red-600 sm:-mx-10 sm:-mt-10 sm:mb-8 print:mx-0 print:mt-0 sm:rounded-t-lg" />

      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={company?.logoUrl || '/images/brand/cansan-logo.png'} alt={company?.name || 'Cansan Solutions'} className="mb-3 h-12 w-auto object-contain sm:h-14" />
          <p className="text-sm font-semibold">{company?.name || 'Cansan Solutions'}</p>
          {address.map((line) => (
            <p key={line} className="text-xs text-zinc-600">{line}</p>
          ))}
          {company?.phone ? <p className="text-xs text-zinc-600">{company.phone}</p> : null}
          {company?.email ? <p className="text-xs text-zinc-600">{company.email}</p> : null}
          {registration.length > 0 ? <p className="mt-1 text-xs text-zinc-500">{registration.join('  ·  ')}</p> : null}
        </div>
        <div className="sm:text-right">
          <p className={label}>{TITLES[data.kind]}</p>
          <p className="text-2xl font-bold tracking-tight sm:text-3xl">{data.number}</p>
          <div className="mt-2">
            <Badge status={data.status} />
          </div>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-5 border-y border-zinc-200 py-5 sm:grid-cols-3 sm:gap-6">
        <div className="sm:col-span-2">
          <p className={`${label} mb-1`}>{data.kind === 'invoice' ? 'Bill to' : data.kind === 'receipt' ? 'Received from' : data.kind === 'delivery' ? 'Deliver to' : 'Prepared for'}</p>
          <p className="text-sm font-semibold">{data.customer.name}</p>
          {data.customer.company ? <p className="text-xs text-zinc-600">{data.customer.company}</p> : null}
          {isDelivery && data.deliveryAddress ? (
            <p className="whitespace-pre-line text-xs text-zinc-600">{data.deliveryAddress}</p>
          ) : data.customer.address ? (
            <p className="whitespace-pre-line text-xs text-zinc-600">{data.customer.address}</p>
          ) : null}
          {[data.customer.phone, data.customer.email].filter(Boolean).length > 0 ? (
            <p className="text-xs text-zinc-600">{[data.customer.phone, data.customer.email].filter(Boolean).join('  ·  ')}</p>
          ) : null}
        </div>
        <dl className="space-y-1.5">
          {details
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 text-xs sm:block">
                <dt className="text-zinc-500">{k}</dt>
                <dd className="font-semibold text-zinc-900">{v}</dd>
              </div>
            ))}
        </dl>
      </div>

      <ul className="mb-6 divide-y divide-zinc-100 border-y border-zinc-200 sm:hidden">
        {data.lineItems.map((item, i) => (
          <li key={item.id || i} className="py-3">
            <p className="break-words text-sm font-medium text-zinc-900">{item.description}</p>
            <div className="mt-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate text-zinc-500">
                {isDelivery ? `Qty ${item.quantity}` : `${item.quantity} × ${money(item.unitPrice)}`}
              </span>
              {!isDelivery ? <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-900">{money(item.total)}</span> : null}
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden sm:block">
        <table className="mb-6 w-full text-sm">
          <thead>
            <tr className="bg-zinc-900 text-white">
              <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide sm:rounded-l sm:px-4">Description</th>
              <th className="w-14 px-2 py-2.5 text-center text-xs font-semibold uppercase tracking-wide">Qty</th>
              {!isDelivery ? (
                <>
                  <th className="w-28 px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wide">Price</th>
                  <th className="w-28 px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wide sm:rounded-r sm:px-4">Amount</th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {data.lineItems.map((item, i) => (
              <tr key={item.id || i} className={i % 2 === 0 ? 'bg-white' : 'bg-zinc-50'}>
                <td className="px-3 py-2.5 text-zinc-800 sm:px-4">{item.description}</td>
                <td className="px-2 py-2.5 text-center tabular-nums text-zinc-600">{item.quantity}</td>
                {!isDelivery ? (
                  <>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-600">{money(item.unitPrice)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums sm:px-4">{money(item.total)}</td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!isDelivery ? (
        <div className="mb-8 flex justify-end">
          <div className="w-full sm:w-72">
            <div className="flex justify-between border-t border-zinc-100 py-1.5 text-sm">
              <span className="text-zinc-600">Subtotal</span>
              <span className="tabular-nums">{money(data.subtotal)}</span>
            </div>
            {data.taxRate > 0 ? (
              <div className="flex justify-between border-t border-zinc-100 py-1.5 text-sm">
                <span className="text-zinc-600">VAT ({data.taxRate}%)</span>
                <span className="tabular-nums">{money(data.taxAmount)}</span>
              </div>
            ) : null}
            {data.discount > 0 ? (
              <div className="flex justify-between border-t border-zinc-100 py-1.5 text-sm">
                <span className="text-zinc-600">Discount</span>
                <span className="tabular-nums text-emerald-700">-{money(data.discount)}</span>
              </div>
            ) : null}
            <div className="mt-2 flex items-center justify-between rounded-lg bg-zinc-900 px-4 py-3 text-white">
              <span className="text-xs font-semibold uppercase tracking-wide">
                {data.kind === 'quote' ? 'Quote total' : data.kind === 'receipt' || data.status === 'paid' ? 'Total paid' : 'Total due'}
              </span>
              <span className="text-xl font-bold tabular-nums">{money(data.total)}</span>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {banks.length > 0 ? (
          <div className="rounded-lg bg-zinc-100 p-4">
            <p className={`${label} mb-2`}>{data.kind === 'invoice' ? 'Pay by bank transfer' : 'Bank details'}</p>
            <p className="mb-2 text-xs font-semibold">Account name: {company?.name || 'Cansan Solutions'}</p>
            <div className="space-y-2">
              {banks.map((account, index) => (
                <div key={`${account.bankName}-${index}`} className="text-xs text-zinc-700">
                  <p className="font-semibold text-zinc-900">{[account.bankName, account.currency].filter(Boolean).join(' · ')}</p>
                  {account.accountNumber ? <p>Account no. {account.accountNumber}</p> : null}
                  {account.branch ? <p>Branch: {account.branch}</p> : null}
                </div>
              ))}
            </div>
            {data.kind === 'invoice' ? <p className="mt-2 text-xs text-zinc-500">Use {data.number} as your payment reference.</p> : null}
          </div>
        ) : null}
        {data.notes ? (
          <div className="rounded-lg border border-zinc-200 p-4">
            <p className={`${label} mb-2`}>Notes</p>
            <p className="whitespace-pre-wrap text-xs text-zinc-700">{data.notes}</p>
          </div>
        ) : null}
      </div>

      <div className="mt-8 border-t border-zinc-200 pt-3 text-xs text-zinc-500">
        {[company?.name, company?.phone, company?.email, company?.website].filter(Boolean).join('  ·  ')}
      </div>

      <style jsx global>{`
        @page { size: A4 portrait; margin: 1.2cm; }
        @media print {
          html, body { height: auto !important; overflow: visible !important; }
          body * { visibility: hidden !important; }
          #document-print, #document-print * { visibility: visible !important; }
          #document-print { position: fixed !important; inset: 0 !important; width: 100% !important; box-sizing: border-box !important; background: white; }
        }
      `}</style>
    </div>
  );
}
