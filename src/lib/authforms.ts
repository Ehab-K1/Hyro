import 'server-only';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/lib/http';

export const back = (req: Request, path: string, q: Record<string, string> = {}) => {
  const u = new URL(path, req.url); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  return NextResponse.redirect(u, 303);
};
export const safeNext = (n: unknown) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/app');
export async function formOf(req: Request) {
  assertSameOrigin(req);
  const f = await req.formData();
  return (k: string) => String(f.get(k) ?? '').trim();
}
