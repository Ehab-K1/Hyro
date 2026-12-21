import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/lib/http';

/** Starts authenticator-app enrolment. The QR code and secret go only to the signed-in user's own screen. */
export async function POST(req: Request) {
  try { assertSameOrigin(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const f = await sb.auth.mfa.listFactors();
  for (const x of f.data?.all ?? []) if (x.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: x.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator ' + new Date().toISOString().slice(0, 10) });
  if (error || !data) return NextResponse.json({ error: 'Could not start set-up' }, { status: 400 });
  return NextResponse.json({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }, { headers: { 'cache-control': 'no-store' } });
}
