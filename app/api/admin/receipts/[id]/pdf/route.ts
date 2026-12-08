export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/check-admin-auth';
import { getCompanyProfile, getReceipt } from '@/lib/db';
import { receiptToSalesData, renderSalesPdf } from '@/lib/render-sales-pdf';
import { pdfResponse } from '@/lib/pdf-response';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  const [receipt, company] = await Promise.all([getReceipt(id), getCompanyProfile()]);
  if (!receipt) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  try {
    const bytes = await renderSalesPdf(receiptToSalesData(receipt), company);
    return pdfResponse(bytes, `${receipt.number}.pdf`, req.nextUrl.searchParams.has('download'));
  } catch (error) {
    console.error('[Receipt PDF] Render failed:', error);
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 });
  }
}
