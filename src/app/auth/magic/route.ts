import { supabaseServer } from '@/lib/supabase/server';
import { back, formOf, safeNext } from '@/lib/authforms';

export async function POST(req: Request) {
  let get; try { get = await formOf(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const next = safeNext(get('next'));
  const sb = await supabaseServer();
  // shouldCreateUser:false → a magic link never creates an account; registration stays invite-only.
  await sb.auth.signInWithOtp({ email: get('email').toLowerCase(), options: { shouldCreateUser: false, emailRedirectTo: new URL(`/auth/callback?next=${encodeURIComponent(next)}`, req.url).toString() } });
  return back(req, '/login', { sent: 'link' }); // same answer whether or not the address has an account
}
