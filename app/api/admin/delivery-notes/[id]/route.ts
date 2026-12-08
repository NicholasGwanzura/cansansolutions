import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import { errorResponse } from '@/lib/api-errors';
import {
  currency,
  customer,
  dateOnly,
  documentTotals,
  lineItems,
  note,
  ValidationError,
} from '@/lib/api-validation';
import type { DeliveryNote } from '@/lib/types';
import { getDeliveryNote, saveDeliveryNote, deleteDeliveryNote } from '@/lib/db';

const DN_STATUSES: DeliveryNote['status'][] = ['draft', 'dispatched', 'delivered', 'cancelled'];

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const dn = await getDeliveryNote(id);
  if (!dn) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(dn);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const existing = await getDeliveryNote(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = (await req.json()) as Partial<DeliveryNote>;
    const items = lineItems(body.lineItems ?? existing.lineItems);
    const totals = documentTotals(
      items,
      body.taxRate ?? existing.taxRate,
      body.discount ?? existing.discount,
    );
    const status = body.status ?? existing.status;
    if (!DN_STATUSES.includes(status)) throw new ValidationError('Invalid delivery note status');
    const number = typeof body.number === 'string' && body.number.trim() ? body.number.trim().slice(0, 40) : existing.number;
    const deliveryDate = 'deliveryDate' in body ? body.deliveryDate : existing.deliveryDate;

    const merged: DeliveryNote = {
      ...existing,
      id,
      number,
      status,
      customer: customer(body.customer ?? existing.customer),
      deliveryAddress: String(body.deliveryAddress ?? existing.deliveryAddress ?? '').slice(0, 500),
      lineItems: items,
      ...totals,
      currency: currency(body.currency ?? existing.currency),
      notes: note(body.notes ?? existing.notes),
      invoiceRef: body.invoiceRef ? String(body.invoiceRef).slice(0, 100) : undefined,
      issueDate: dateOnly(body.issueDate ?? existing.issueDate, 'Issue date'),
      deliveryDate: deliveryDate ? dateOnly(deliveryDate, 'Delivery date') : undefined,
      createdAt: existing.createdAt,
    };

    const saved = await saveDeliveryNote(merged);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to update delivery note');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const deleted = await deleteDeliveryNote(id);
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
