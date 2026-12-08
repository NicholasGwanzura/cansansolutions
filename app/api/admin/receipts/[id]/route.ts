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
import type { Receipt } from '@/lib/types';
import { getReceipt, saveReceipt, deleteReceipt } from '@/lib/db';

const PAYMENT_METHODS: Receipt['paymentMethod'][] = ['cash', 'card', 'bank_transfer', 'mobile_money', 'other'];

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const receipt = await getReceipt(id);
  if (!receipt) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(receipt);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const existing = await getReceipt(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = (await req.json()) as Partial<Receipt>;
    const items = lineItems(body.lineItems ?? existing.lineItems);
    const totals = documentTotals(
      items,
      body.taxRate ?? existing.taxRate,
      body.discount ?? existing.discount,
    );
    const paymentMethod = body.paymentMethod ?? existing.paymentMethod;
    if (!PAYMENT_METHODS.includes(paymentMethod)) throw new ValidationError('Invalid payment method');
    const number = typeof body.number === 'string' && body.number.trim() ? body.number.trim().slice(0, 40) : existing.number;

    const merged: Receipt = {
      ...existing,
      id,
      number,
      customer: customer(body.customer ?? existing.customer),
      lineItems: items,
      ...totals,
      currency: currency(body.currency ?? existing.currency),
      paymentMethod,
      notes: note(body.notes ?? existing.notes),
      paidAt: dateOnly(body.paidAt ?? existing.paidAt, 'Paid date'),
      createdAt: existing.createdAt,
    };

    const saved = await saveReceipt(merged);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to update receipt');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const deleted = await deleteReceipt(id);
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
