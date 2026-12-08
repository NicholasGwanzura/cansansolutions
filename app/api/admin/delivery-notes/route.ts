import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { DeliveryNote } from '@/lib/types';
import { createDeliveryNote, getDeliveryNotes } from '@/lib/db';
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
  return NextResponse.json(await getDeliveryNotes());
}

export async function POST(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<DeliveryNote>;
    const items = lineItems(body.lineItems);
    const totals = documentTotals(items, body.taxRate, body.discount);

    const dn: DeliveryNote = {
      id: body.id || `dn-${Date.now()}`,
      number: typeof body.number === 'string' ? body.number.trim().slice(0, 40) : '',
      status: body.status || 'draft',
      customer: customer(body.customer),
      deliveryAddress: String(body.deliveryAddress || '').slice(0, 500),
      lineItems: items,
      ...totals,
      currency: currency(body.currency),
      notes: note(body.notes),
      invoiceRef: body.invoiceRef ? String(body.invoiceRef).slice(0, 100) : undefined,
      issueDate: dateOnly(body.issueDate || new Date().toISOString().split('T')[0], 'Issue date'),
      deliveryDate: body.deliveryDate ? dateOnly(body.deliveryDate, 'Delivery date') : undefined,
    };

    const saved = await createDeliveryNote(dn);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to create delivery note');
  }
}
