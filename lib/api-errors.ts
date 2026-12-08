import { NextResponse } from 'next/server';
import { ValidationError } from './api-validation';
import { DocumentNumberError } from './db';

/**
 * Map a thrown error to a friendly JSON response. Validation errors are safe
 * to show; everything else is logged and replaced with a generic message so
 * raw database text never reaches the client.
 */
export function errorResponse(error: unknown, fallback: string) {
  if (error instanceof ValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof DocumentNumberError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
    return NextResponse.json(
      { error: 'That document number is already in use. Please choose another.' },
      { status: 409 },
    );
  }
  console.error(`[Admin API] ${fallback}:`, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
