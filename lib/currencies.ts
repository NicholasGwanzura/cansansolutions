/**
 * Single source of truth for the currencies the admin documents support.
 * Used by the admin UI (invoices, quotes, receipts, POS, expenses) and by
 * server-side validation, so the two can never drift apart.
 */
export const CURRENCIES = ['USD', 'ZWG', 'ZWL', 'ZAR', 'GBP', 'EUR'] as const;

export type CurrencyCode = (typeof CURRENCIES)[number];

export function isCurrencyCode(value: string): value is CurrencyCode {
  return (CURRENCIES as readonly string[]).includes(value);
}

/** Sort currency codes with USD first, then the rest in list order. */
export function sortCurrencies(codes: string[]): string[] {
  const rank = (code: string) => {
    const index = (CURRENCIES as readonly string[]).indexOf(code);
    return index === -1 ? CURRENCIES.length : index;
  };
  return [...codes].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
