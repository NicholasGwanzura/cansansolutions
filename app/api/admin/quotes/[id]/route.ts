import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import { errorResponse } from '@/lib/api-errors';
import {
  bankAccounts,
  currency,
  customer,
  dateOnly,
  documentTotals,
  lineItems,
  note,
  ValidationError,
} from '@/lib/api-validation';
import type { Quote } from '@/lib/types';
import { getQuote, saveQuote, deleteQuote } from '@/lib/db';

const QUOTE_STATUSES: Quote['status'][] = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const quote = await getQuote(id);
  if (!quote) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(quote);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const existing = await getQuote(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = (await req.json()) as Partial<Quote>;
    const items = lineItems(body.lineItems ?? existing.lineItems);
    const totals = documentTotals(
      items,
      body.taxRate ?? existing.taxRate,
      body.discount ?? existing.discount,
    );
    const status = body.status ?? existing.status;
    if (!QUOTE_STATUSES.includes(status)) throw new ValidationError('Invalid quote status');
    const number = typeof body.number === 'string' && body.number.trim() ? body.number.trim().slice(0, 40) : existing.number;

    const merged: Quote = {
      ...existing,
      id,
      number,
      status,
      customer: customer(body.customer ?? existing.customer),
      lineItems: items,
      ...totals,
      currency: currency(body.currency ?? existing.currency),
      notes: note(body.notes ?? existing.notes),
      issueDate: dateOnly(body.issueDate ?? existing.issueDate, 'Issue date'),
      validUntil: dateOnly(body.validUntil ?? existing.validUntil, 'Valid until'),
      bankAccounts: bankAccounts(
        'bankAccounts' in body ? body.bankAccounts : existing.bankAccounts,
      ),
      createdAt: existing.createdAt,
    };

    const saved = await saveQuote(merged);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to update quote');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const deleted = await deleteQuote(id);
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
