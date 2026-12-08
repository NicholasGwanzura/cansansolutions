import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import {
  getInvoices,
  getQuotes,
  getReceipts,
  getExpenses,
  getProducts,
  getClients,
  getDeliveryNotes,
} from '@/lib/db';
import { sumByCurrency } from '@/lib/money';

const LOW_STOCK_THRESHOLD = 5;

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' (or ISO / Date) -> 'YYYY-MM-DD' without any timezone shift. */
function dayKey(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : monthKey(value) + `-${String(value.getDate()).padStart(2, '0')}`;
  const str = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(str) ? str.slice(0, 10) : '';
}

/** Local calendar date for a document date string; NaN-safe. */
function localDate(value: unknown): Date | null {
  const key = dayKey(value);
  if (!key) return null;
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysBetween(a: string, b: Date) {
  const d = localDate(a);
  if (!d) return Number.NaN;
  return Math.round((d.getTime() - b.getTime()) / 86_400_000);
}

export async function GET(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [invoices, quotes, receipts, expenses, products, clients, deliveryNotes] =
      await Promise.all([
        getInvoices(),
        getQuotes(),
        getReceipts(),
        getExpenses(),
        getProducts(),
        getClients(),
        getDeliveryNotes(),
      ]);

    const now = new Date();
    const mtdKey = monthKey(now);
    const inMonth = (date: unknown) => dayKey(date).startsWith(mtdKey);

    const sumOf = <T extends { currency: string }>(rows: T[], get: (row: T) => number) =>
      sumByCurrency(rows, (r) => r.currency, get);

    const mtdReceived = sumOf(receipts.filter((r) => inMonth(r.paidAt)), (r) => r.total);
    const mtdInvoiced = sumOf(invoices.filter((i) => inMonth(i.issueDate)), (i) => i.total);
    const mtdExpenses = sumOf(expenses.filter((e) => inMonth(e.date)), (e) => e.amount);
    // Net cash per currency: received minus expenses.
    const netMap = new Map<string, number>();
    for (const e of mtdReceived) netMap.set(e.currency, (netMap.get(e.currency) ?? 0) + e.amount);
    for (const e of mtdExpenses) netMap.set(e.currency, (netMap.get(e.currency) ?? 0) - e.amount);
    const netCashMtd = sumByCurrency(
      [...netMap.entries()],
      ([c]) => c,
      ([, v]) => v,
    );

    const outstandingInvoices = invoices.filter((i) => ['draft', 'sent', 'overdue'].includes(i.status));
    const outstanding = sumOf(outstandingInvoices, (i) => i.total);

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const overdueInvoices = invoices.filter((i) => {
      if (i.status === 'overdue') return true;
      if (!['draft', 'sent'].includes(i.status)) return false;
      const delta = daysBetween(i.dueDate, today);
      return Number.isFinite(delta) && delta < 0;
    });
    const overdueAmount = sumOf(overdueInvoices, (i) => i.total);

    const pendingQuotes = quotes.filter((q) => ['draft', 'sent'].includes(q.status));
    const pendingQuotesAmount = sumOf(pendingQuotes, (q) => q.total);
    const acceptedQuotesMtd = sumOf(
      quotes.filter((q) => q.status === 'accepted' && inMonth(q.issueDate)),
      (q) => q.total,
    );

    // ─── KPIs ───
    const summary = {
      mtdInvoiced,
      mtdReceived,
      mtdExpenses,
      netCashMtd,
      outstanding,
      outstandingCount: outstandingInvoices.length,
      overdueAmount,
      overdueCount: overdueInvoices.length,
      quotesPending: pendingQuotesAmount,
      quotesPendingCount: pendingQuotes.length,
      acceptedQuotesMtd,
      totalClients: clients.length,
      totalProducts: products.length,
    };

    // ─── Attention panel ───
    const expiringQuotes = quotes
      .filter((q) => ['draft', 'sent'].includes(q.status) && q.validUntil)
      .map((q) => ({ ...q, _daysLeft: daysBetween(q.validUntil, today) }))
      .filter((q) => Number.isFinite(q._daysLeft) && q._daysLeft >= 0 && q._daysLeft <= 7)
      .sort((a, b) => (a._daysLeft as number) - (b._daysLeft as number));

    const outOfStockFeatured = products.filter((p) => p.featured && !p.inStock);
    const lowStock = products.filter(
      (p) =>
        p.inStock &&
        typeof p.stockCount === 'number' &&
        p.stockCount <= LOW_STOCK_THRESHOLD &&
        p.stockCount > 0,
    );

    const attention = {
      overdueInvoices: overdueInvoices.slice(0, 5).map((i) => ({
        id: i.id,
        number: i.number,
        customer: i.customer.name,
        total: i.total,
        currency: i.currency,
        dueDate: i.dueDate,
        daysLate: Math.abs(daysBetween(i.dueDate, today) || 0),
      })),
      expiringQuotes: expiringQuotes.slice(0, 5).map((q) => ({
        id: q.id,
        number: q.number,
        customer: q.customer.name,
        total: q.total,
        currency: q.currency,
        validUntil: q.validUntil,
        daysLeft: q._daysLeft as number,
      })),
      outOfStockFeatured: outOfStockFeatured.slice(0, 5).map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
      })),
      lowStock: lowStock.slice(0, 5).map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        stockCount: p.stockCount ?? 0,
      })),
    };

    // ─── Revenue vs expenses (last 12 months) ───
    const months: { key: string; label: string; revenue: number; expenses: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = monthKey(d);
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const revenue = receipts
        .filter((r) => r.currency === 'USD' && dayKey(r.paidAt).startsWith(key))
        .reduce((s, r) => s + r.total, 0);
      const monthExpenses = expenses
        .filter((e) => e.currency === 'USD' && dayKey(e.date).startsWith(key))
        .reduce((s, e) => s + e.amount, 0);
      months.push({ key, label, revenue, expenses: monthExpenses });
    }

    // ─── Top customers (last 90 days, by invoiced amount) ───
    const ninetyDaysAgo = new Date(today.getTime() - 90 * 86_400_000);
    const recentInvoices = invoices.filter((i) => {
      const d = localDate(i.issueDate);
      return d !== null && d >= ninetyDaysAgo;
    });
    const customerMap = new Map<
      string,
      { name: string; currency: string; invoiceCount: number; totalInvoiced: number; totalPaid: number }
    >();
    for (const inv of recentInvoices) {
      const name = inv.customer.name || 'Unknown';
      const mapKey = `${name}|${inv.currency}`;
      const row = customerMap.get(mapKey) ?? {
        name,
        currency: inv.currency,
        invoiceCount: 0,
        totalInvoiced: 0,
        totalPaid: 0,
      };
      row.invoiceCount += 1;
      row.totalInvoiced += inv.total;
      if (inv.status === 'paid') row.totalPaid += inv.total;
      customerMap.set(mapKey, row);
    }
    const topCustomers = Array.from(customerMap.values())
      .sort((a, b) => b.totalInvoiced - a.totalInvoiced)
      .slice(0, 5);

    // ─── Recent activity (latest 10) ───
    const activity = [
      ...invoices.map((i) => ({
        type: 'invoice' as const,
        label: `Invoice ${i.number}`,
        description: i.customer.name || '-',
        amount: i.total,
        currency: i.currency,
        date: i.issueDate,
        status: i.status,
        href: `/admin/invoices`,
      })),
      ...quotes.map((q) => ({
        type: 'quote' as const,
        label: `Quote ${q.number}`,
        description: q.customer.name || '-',
        amount: q.total,
        currency: q.currency,
        date: q.issueDate,
        status: q.status,
        href: `/admin/quotes`,
      })),
      ...receipts.map((r) => ({
        type: 'receipt' as const,
        label: `Receipt ${r.number}`,
        description: r.customer.name || '-',
        amount: r.total,
        currency: r.currency,
        date: r.paidAt,
        status: 'paid',
        href: `/admin/receipts`,
      })),
      ...expenses.map((e) => ({
        type: 'expense' as const,
        label: e.description || 'Expense',
        description: e.vendor || e.category,
        amount: e.amount,
        currency: e.currency,
        date: e.date,
        status: e.category,
        href: `/admin/expenses`,
      })),
      ...deliveryNotes.map((d) => ({
        type: 'delivery' as const,
        label: `Delivery ${d.number}`,
        description: d.customer.name || '-',
        amount: d.total,
        currency: d.currency,
        date: d.issueDate,
        status: d.status,
        href: `/admin/delivery-notes`,
      })),
    ]
      .filter((a) => a.date)
      .sort((a, b) => dayKey(b.date).localeCompare(dayKey(a.date)))
      .slice(0, 12);

    return NextResponse.json({
      summary,
      attention,
      months,
      topCustomers,
      activity,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to build overview';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
