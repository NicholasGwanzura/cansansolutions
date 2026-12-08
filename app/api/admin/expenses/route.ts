import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { Expense } from '@/lib/types';
import { getExpenses, saveExpense } from '@/lib/db';
import { errorResponse } from '@/lib/api-errors';
import { currency, dateOnly, finiteNumber, ValidationError } from '@/lib/api-validation';
import { round2 } from '@/lib/money';

export async function GET(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json(await getExpenses());
}

export async function POST(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json() as Partial<Expense>;
    const expense: Expense = {
      id: body.id || `exp-${Date.now()}`,
      date: dateOnly(body.date || new Date().toISOString().split('T')[0], 'Date'),
      category: body.category || 'other',
      description: String(body.description || '').trim().slice(0, 500),
      amount: round2(finiteNumber(body.amount ?? 0, 'Amount', { min: 0, max: 100000000 })),
      currency: currency(body.currency),
      vendor: body.vendor || '',
      notes: body.notes,
    };

    if (!expense.description) throw new ValidationError('Description is required');
    const saved = await saveExpense(expense);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to create expense');
  }
}
