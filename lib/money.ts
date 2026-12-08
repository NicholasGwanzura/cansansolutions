import { sortCurrencies } from './currencies';

/** Round to 2 decimal places, avoiding binary float drift (1.005 -> 1.01). */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  return value < 0 ? -rounded : rounded;
}

export type DocumentTotals = {
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
};

/**
 * Compute document totals from line totals. Every step is rounded so the UI,
 * the stored values and the PDF always agree to the cent.
 */
export function computeTotals(
  lineTotals: number[],
  taxRate: number,
  discount: number,
): DocumentTotals {
  const subtotal = round2(lineTotals.reduce((sum, value) => sum + round2(value), 0));
  const roundedDiscount = round2(discount);
  const taxAmount = round2((subtotal * taxRate) / 100);
  const total = round2(subtotal + taxAmount - roundedDiscount);
  return { subtotal, discount: roundedDiscount, taxAmount, total };
}

/** Sum amounts per currency. Returns entries with USD first. */
export function sumByCurrency<T>(
  rows: T[],
  getCurrency: (row: T) => string,
  getAmount: (row: T) => number,
): Array<{ currency: string; amount: number }> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const code = (getCurrency(row) || 'USD').toUpperCase();
    totals.set(code, round2((totals.get(code) ?? 0) + getAmount(row)));
  }
  return sortCurrencies([...totals.keys()]).map((code) => ({
    currency: code,
    amount: totals.get(code) ?? 0,
  }));
}

/** Locale-formatted money that never throws on an unknown currency code. */
export function formatCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

type RecalcLine = { quantity: number; unitPrice: number; total: number };
type RecalcDoc = {
  lineItems: RecalcLine[];
  taxRate: number;
  discount: number;
  subtotal: number;
  taxAmount: number;
  total: number;
};

/**
 * Recompute line totals and document totals for the editor UI. Uses the same
 * rounding as the server so what you see is what is stored and printed. The
 * discount is capped at the subtotal.
 */
export function recalcDocument<T extends RecalcDoc>(doc: T): T {
  const lineItems = doc.lineItems.map((item) => ({
    ...item,
    total: round2((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)),
  }));
  const subtotal = round2(lineItems.reduce((sum, item) => sum + item.total, 0));
  const discount = Math.min(round2(Math.max(0, Number(doc.discount) || 0)), subtotal);
  const taxRate = Math.max(0, Number(doc.taxRate) || 0);
  const taxAmount = round2((subtotal * taxRate) / 100);
  const total = round2(subtotal + taxAmount - discount);
  return { ...doc, lineItems, subtotal, discount, taxRate, taxAmount, total };
}
