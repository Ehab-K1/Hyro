import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { assertSameOrigin, audit } from '@/lib/http';

export async function POST(req: Request) {
  try { assertSameOrigin(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { password } = await req.json();
  if (typeof password !== 'string' || password.length < 12) return NextResponse.json({ error: 'Use at least 12 characters' }, { status: 400 });
  const f = await sb.auth.mfa.listFactors(); const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if ((f.data?.totp ?? []).some((x) => x.status === 'verified') && aal?.currentLevel !== 'aal2') return NextResponse.json({ error: 'Confirm with your authenticator code first' }, { status: 403 });
  const { error } = await sb.auth.updateUser({ password });
  if (error) return NextResponse.json({ error: 'Could not change the password (it may be too common)' }, { status: 400 });
  await audit(u.user.id, 'password.changed', { req });
  return NextResponse.json({ ok: true });
}
