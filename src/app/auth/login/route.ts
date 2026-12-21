import { supabaseServer } from '@/lib/supabase/server';
import { back, formOf, safeNext } from '@/lib/authforms';

export async function POST(req: Request) {
  let get; try { get = await formOf(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const next = safeNext(get('next'));
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email: get('email').toLowerCase(), password: get('password') });
  if (error) return back(req, '/login', { error: 'signin', next });
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2') return back(req, '/login/mfa', { next });
  return back(req, next);
}
