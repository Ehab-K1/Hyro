import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { back, formOf, safeNext } from '@/lib/authforms';
import { assertSameOrigin } from '@/lib/http';

/** Verifies a 6-digit authenticator code. Form posts (sign-in) redirect; JSON posts (enrolment, step-up) answer JSON. */
export async function POST(req: Request) {
  const isJson = (req.headers.get('content-type') ?? '').includes('application/json');
  let code = '', factorId = '', next = '/app';
  try {
    if (isJson) { assertSameOrigin(req); const b = await req.json(); code = String(b.code ?? ''); factorId = String(b.factorId ?? ''); }
    else { const get = await formOf(req); code = get('code'); next = safeNext(get('next')); }
  } catch { return new Response('Bad origin', { status: 403 }); }
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return isJson ? NextResponse.json({ error: 'Sign in required' }, { status: 401 }) : back(req, '/login');
  if (!factorId) { const f = await sb.auth.mfa.listFactors(); factorId = f.data?.totp?.find((x) => x.status === 'verified')?.id ?? f.data?.totp?.[0]?.id ?? ''; }
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s+/g, '') });
  if (isJson) return error ? NextResponse.json({ error: 'That code didn’t work. Try the newest one.' }, { status: 400 }) : NextResponse.json({ ok: true });
  return error ? back(req, '/login/mfa', { error: 'code', next }) : back(req, next);
}
