import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/lib/http';

export async function POST(req: Request) {
  try { assertSameOrigin(req); } catch { return new Response('Bad origin', { status: 403 }); }
  const scope = new URL(req.url).searchParams.get('scope') === 'global' ? 'global' : 'local';
  const sb = await supabaseServer();
  await sb.auth.signOut({ scope });
  return NextResponse.redirect(new URL('/login?signedout=1', req.url), 303);
}
