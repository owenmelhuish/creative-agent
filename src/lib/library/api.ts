import 'server-only';
import { NextResponse } from 'next/server';

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function notFound(message = 'Not found') {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(error: unknown, hint = 'Server error') {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[api] ${hint}:`, message);
  return NextResponse.json({ error: hint, detail: message }, { status: 500 });
}

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Missing or empty field: ${field}`);
  }
  return value.trim();
}

export function optionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function requireBrandId(searchParams: URLSearchParams): string {
  const brandId = searchParams.get('brandId');
  if (!brandId) throw new Error('Missing brandId');
  return brandId;
}
