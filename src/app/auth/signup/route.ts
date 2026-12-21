import { supabaseServer } from '@/lib/supabase/server';
import { back, formOf } from '@/lib/authforms';

export async function POST(req: Request) {
  let get; try { get = await formOf(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const password = get('password');
  if (password.length < 12) return back(req, '/login', { mode: 'signup', error: 'weak' });
  const sb = await supabaseServer();
  const { error } = await sb.auth.signUp({ email: get('email').toLowerCase(), password, options: { emailRedirectTo: new URL('/auth/callback?next=/onboarding', req.url).toString() } });
  if (error) return back(req, '/login', { mode: 'signup', error: /invitation/i.test(error.message) || /Database error/i.test(error.message) ? 'invite' : 'signup' });
  return back(req, '/login', { sent: 'confirm' });
}
