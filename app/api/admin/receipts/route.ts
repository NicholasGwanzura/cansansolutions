import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { Receipt } from '@/lib/types';
import { createReceipt, getReceipts } from '@/lib/db';
import { errorResponse } from '@/lib/api-errors';
import {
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
  return NextResponse.json(await getReceipts());
}

export async function POST(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<Receipt>;
    const items = lineItems(body.lineItems);
    const totals = documentTotals(items, body.taxRate, body.discount);

    const receipt: Receipt = {
      id: body.id || `rec-${Date.now()}`,
      number: typeof body.number === 'string' ? body.number.trim().slice(0, 40) : '',
      invoiceId: body.invoiceId,
      customer: customer(body.customer),
      lineItems: items,
      ...totals,
      currency: currency(body.currency),
      paymentMethod: body.paymentMethod || 'cash',
      notes: note(body.notes),
      paidAt: dateOnly(body.paidAt || new Date().toISOString().split('T')[0], 'Paid date'),
    };

    const saved = await createReceipt(receipt);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to create receipt');
  }
}
