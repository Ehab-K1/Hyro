import { supabaseServer } from '@/lib/supabase/server';
import { back, formOf } from '@/lib/authforms';

export async function POST(req: Request) {
  let get; try { get = await formOf(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const sb = await supabaseServer();
  await sb.auth.resetPasswordForEmail(get('email').toLowerCase(), { redirectTo: new URL('/auth/callback?next=/settings/security?reset=1', req.url).toString() });
  return back(req, '/login', { sent: 'reset' });
}
