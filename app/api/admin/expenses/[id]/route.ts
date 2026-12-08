import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import { errorResponse } from '@/lib/api-errors';
import { currency, dateOnly, finiteNumber } from '@/lib/api-validation';
import { round2 } from '@/lib/money';
import type { Expense } from '@/lib/types';
import { getExpense, saveExpense, deleteExpense } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const expense = await getExpense(id);
  if (!expense) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(expense);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const existing = await getExpense(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = await req.json() as Partial<Expense>;
    const merged: Expense = {
      ...existing,
      ...body,
      date: dateOnly(body.date ?? existing.date, 'Date'),
      description: String(body.description ?? existing.description).trim().slice(0, 500),
      amount: round2(finiteNumber(body.amount ?? existing.amount, 'Amount', { min: 0, max: 100000000 })),
      currency: currency(body.currency ?? existing.currency),
      id,
      createdAt: existing.createdAt,
    };

    const saved = await saveExpense(merged);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to update expense');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const deleted = await deleteExpense(id);
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
