export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { Invoice } from '@/lib/types';
import { createInvoiceFromQuote, getQuote } from '@/lib/db';
import { errorResponse } from '@/lib/api-errors';

/** Create a draft invoice from a quote and mark the quote accepted. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const quote = await getQuote(id);
    if (!quote) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });

    const today = new Date();
    const issueDate = today.toISOString().slice(0, 10);
    const due = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000);
    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      number: '',
      status: 'draft',
      customer: quote.customer,
      lineItems: quote.lineItems,
      subtotal: quote.subtotal,
      taxRate: quote.taxRate,
      taxAmount: quote.taxAmount,
      discount: quote.discount,
      total: quote.total,
      currency: quote.currency,
      notes: quote.notes,
      issueDate,
      dueDate: due.toISOString().slice(0, 10),
      bankAccounts: quote.bankAccounts ?? null,
    };

    const saved = await createInvoiceFromQuote(invoice, quote.id);
    return NextResponse.json({ invoice: saved });
  } catch (error) {
    return errorResponse(error, 'Failed to convert the quote');
  }
}
