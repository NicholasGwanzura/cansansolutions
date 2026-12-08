import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { Invoice } from '@/lib/types';
import { errorResponse } from '@/lib/api-errors';
import { getInvoice, saveInvoice, deleteInvoice } from '@/lib/db';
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

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const invoice = await getInvoice(id);
  if (!invoice) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(invoice);
}

const INVOICE_STATUSES: Invoice['status'][] = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];
const LOCKED_STATUSES: Invoice['status'][] = ['paid', 'cancelled'];

function sameMoney(a: number, b: number) {
  return Math.abs(a - b) < 0.005;
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const existing = await getInvoice(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = (await req.json()) as Partial<Invoice>;
    const items = lineItems(body.lineItems ?? existing.lineItems);
    const totals = documentTotals(
      items,
      body.taxRate ?? existing.taxRate,
      body.discount ?? existing.discount,
    );
    const nextCurrency = currency(body.currency ?? existing.currency);
    const status = body.status ?? existing.status;
    if (!INVOICE_STATUSES.includes(status)) throw new ValidationError('Invalid invoice status');

    // Paid and cancelled invoices are financial records: their items, totals
    // and currency are frozen. Status (e.g. paid -> cancelled) may still change.
    if (LOCKED_STATUSES.includes(existing.status)) {
      const itemsChanged =
        items.length !== existing.lineItems.length ||
        items.some((item, index) => {
          const old = existing.lineItems[index];
          return (
            !old ||
            item.description !== old.description ||
            !sameMoney(item.quantity, old.quantity) ||
            !sameMoney(item.unitPrice, old.unitPrice)
          );
        });
      if (
        itemsChanged ||
        nextCurrency !== existing.currency ||
        !sameMoney(totals.total, existing.total) ||
        !sameMoney(totals.discount, existing.discount) ||
        !sameMoney(totals.taxRate, existing.taxRate)
      ) {
        return NextResponse.json(
          {
            error: `This invoice is ${existing.status}, so its items, totals and currency can't be changed. Change the status first if you need to edit it.`,
          },
          { status: 409 },
        );
      }
    }

    const number =
      typeof body.number === 'string' && body.number.trim()
        ? body.number.trim().slice(0, 40)
        : existing.number;

    const merged: Invoice = {
      ...existing,
      id,
      number,
      status,
      lineItems: items,
      ...totals,
      customer: customer(body.customer ?? existing.customer),
      currency: nextCurrency,
      notes: note(body.notes ?? existing.notes),
      issueDate: dateOnly(body.issueDate ?? existing.issueDate, 'Issue date'),
      dueDate: dateOnly(body.dueDate ?? existing.dueDate, 'Due date'),
      bankAccounts: bankAccounts(
        'bankAccounts' in body ? body.bankAccounts : existing.bankAccounts,
      ),
      createdAt: existing.createdAt,
    };

    const saved = await saveInvoice(merged);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error, 'Failed to update invoice');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const existing = await getInvoice(id);
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (existing.status === 'paid' && req.nextUrl.searchParams.get('confirm') !== '1') {
    return NextResponse.json(
      { error: 'This invoice is paid. Deleting it needs explicit confirmation.' },
      { status: 409 },
    );
  }
  const deleted = await deleteInvoice(id);
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
