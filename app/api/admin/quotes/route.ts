import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { Quote } from '@/lib/types';
import { createQuote, getQuotes } from '@/lib/db';
import { errorResponse } from '@/lib/api-errors';
import {
  bankAccounts,
  currency,
  customer,
  dateOnly,
  documentTotals,
  lineItems,
  note,
} from '@/lib/api-validation';

export async function GET(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json(await getQuotes());
}

export async function POST(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<Quote>;
    const items = lineItems(body.lineItems);
    const totals = documentTotals(items, body.taxRate, body.discount);

    const quote: Quote = {
      id: body.id || `quo-${Date.now()}`,
      number: typeof body.number === 'string' ? body.number.trim().slice(0, 40) : '',
      status: body.status || 'draft',
      customer: customer(body.customer),
      lineItems: items,
      ...totals,
      currency: currency(body.currency),
      notes: note(body.notes),
      issueDate: dateOnly(body.issueDate || new Date().toISOString().split('T')[0], 'Issue date'),
      validUntil: dateOnly(
        body.validUntil || new Date().toISOString().split('T')[0],
        'Valid until',
      ),
      bankAccounts: bankAccounts(body.bankAccounts),
    };

    const saved = await createQuote(quote);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to create quote');
  }
}
