export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import type { Invoice, PaymentMethod, Receipt } from '@/lib/types';
import { createPaidSale } from '@/lib/db';
import { errorResponse } from '@/lib/api-errors';
import {
  currency,
  customer,
  documentTotals,
  lineItems,
  note,
  ValidationError,
} from '@/lib/api-validation';

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'bank_transfer', 'mobile_money', 'other'];

/** Create a paid invoice and its receipt in one transaction. */
export async function POST(req: NextRequest) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      customer?: unknown;
      lineItems?: unknown;
      taxRate?: unknown;
      discount?: unknown;
      currency?: unknown;
      paymentMethod?: unknown;
      notes?: unknown;
    };
    const items = lineItems(body.lineItems);
    const totals = documentTotals(items, body.taxRate, body.discount);
    const paymentMethod = (body.paymentMethod ?? 'cash') as PaymentMethod;
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      throw new ValidationError('Invalid payment method');
    }
    const info = customer(body.customer);
    const code = currency(body.currency);
    const today = new Date().toISOString().slice(0, 10);
    const stamp = Date.now();

    const invoice: Invoice = {
      id: `inv-${stamp}`,
      number: '',
      status: 'paid',
      customer: info,
      lineItems: items,
      ...totals,
      currency: code,
      notes: note(body.notes),
      issueDate: today,
      dueDate: today,
      bankAccounts: null,
    };

    const sale = await createPaidSale(
      invoice,
      (saved): Receipt => ({
        id: `rec-${stamp}`,
        number: '',
        invoiceId: saved.id,
        customer: info,
        lineItems: items,
        ...totals,
        currency: code,
        paymentMethod,
        notes: note(body.notes),
        paidAt: today,
      }),
    );
    return NextResponse.json(sale);
  } catch (error) {
    return errorResponse(error, 'Failed to complete the sale');
  }
}
