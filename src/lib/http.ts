import 'server-only';
import { NextResponse } from 'next/server';
import { currentUser, type AuthedUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createHmac, createHash } from 'crypto';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function body<T = Record<string, any>>(req: Request, max = 200_000): Promise<T> {
  const t = await req.text();
  if (t.length > max) throw new HttpError(413, 'Request too large');
  try { return (t ? JSON.parse(t) : {}) as T; } catch { throw new HttpError(400, 'Bad request'); }
}

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

export function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } }); }

/** Wraps a route: resolves the verified user, enforces same-origin for writes, maps errors to safe messages. */
export function route<T>(handler: (ctx: { user: AuthedUser; req: Request; params: Record<string, string> }) => Promise<T>, opts: { aal2?: boolean } = {}) {
  return async (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') assertSameOrigin(req);
      const user = await currentUser();
      if (!user) throw new HttpError(401, 'Sign in required');
      if (opts.aal2 && user.aal !== 'aal2') throw new HttpError(403, 'Confirm with your authenticator code first');
      const params = (await ctx?.params) ?? {};
      for (const v of Object.values(params)) if (!UUID.test(v)) throw new HttpError(404, 'Not found');
      const out = await handler({ user, req, params });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      const st = (e as { status?: number })?.status;
      if (st && st >= 400 && st < 500) return json({ error: (e as Error).message }, st);
      console.error('route error', (e as Error)?.name, redact((e as Error)?.message));
      return json({ error: 'Something went wrong. Your progress is saved.' }, 500);
    }
  };
}

/** CSRF defence for cookie-authenticated writes: the Origin must be our own. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!origin || !host) throw new HttpError(403, 'Bad origin');
  try { if (new URL(origin).host !== host) throw new HttpError(403, 'Bad origin'); } catch { throw new HttpError(403, 'Bad origin'); }
}

export function ipHash(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  // Keyed hash: without the server's secret key, the stored value can't be reversed to an IP address.
  return ip ? createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev').update(ip).digest('hex').slice(0, 24) : null;
}

export async function audit(userId: string | null, action: string, opts: { target?: string; req?: Request; meta?: Record<string, unknown>; actor?: string } = {}) {
  await supabaseAdmin().from('audit_events').insert({
    user_id: userId, action, actor: opts.actor ?? 'user', target: opts.target ?? null,
    ip_hash: opts.req ? ipHash(opts.req) : null, meta: opts.meta ?? {},
  } as never);
}

/** Simple per-user rate limit using recent usage rows. */
export async function rateLimit(userId: string, kind: string, max: number, windowSec: number) {
  const since = new Date(Date.now() - windowSec * 1000).toISOString();
  const { count } = await supabaseAdmin().from('usage_records').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('kind', kind).gte('at', since);
  if ((count ?? 0) >= max) throw new HttpError(429, 'Slow down a little and try again shortly.');
  await supabaseAdmin().from('usage_records').insert({ user_id: userId, kind } as never);
}

export function redact(s?: string) {
  return (s ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone]').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]').slice(0, 300);
}
