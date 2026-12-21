import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { assertSameOrigin, audit } from '@/lib/http';

export async function POST(req: Request) {
  try { assertSameOrigin(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return NextResponse.json({ error: 'Confirm with your authenticator code first' }, { status: 403 });
  const { factorId } = await req.json();
  const { error } = await sb.auth.mfa.unenroll({ factorId: String(factorId) });
  if (error) return NextResponse.json({ error: 'Could not remove it' }, { status: 400 });
  await audit(u.user.id, 'mfa.removed', { req });
  return NextResponse.json({ ok: true });
}
