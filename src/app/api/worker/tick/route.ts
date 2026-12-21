import { timingSafeEqual } from 'node:crypto';
import { after } from 'next/server';
import { tick, enqueue } from '@/lib/queue';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * Who may wake the worker: the database's own minute job (pg_cron + pg_net), which sends a token that is
 * generated and kept inside Supabase Vault, or an operator holding WORKER_SECRET. Anyone else gets a 404.
 */
async function authorized(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ') || auth.length > 200) return false;
  const token = auth.slice(7);
  if (process.env.WORKER_SECRET && same(token, process.env.WORKER_SECRET)) return true;
  const { data } = await supabaseAdmin().rpc('verify_worker_token' as never, { p_token: token } as never);
  return data === true;
}

/** Queues each user's scheduled discovery when its local time comes up (the tick runs every minute). */
async function scheduleDiscovery(now = new Date()) {
  const a = supabaseAdmin();
  const { data } = await a.from('user_settings').select('user_id,discovery_schedule,paused,profiles!inner(timezone,onboarding)').eq('paused', false).limit(5000);
  for (const r of (data ?? []) as any[]) {
    if (!r.profiles?.onboarding?.done) continue;
    const tz = r.profiles?.timezone || 'America/Toronto';
    const hm = new Intl.DateTimeFormat('en-CA', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(now).replace(/^24/, '00');
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
    if ((r.discovery_schedule ?? []).includes(hm)) await enqueue(r.user_id, 'discover', { idem: `discover:${day}:${hm}`, payload: { scheduled: true } });
  }
}

async function handle(req: Request) {
  if (!(await authorized(req))) return new Response('Not found', { status: 404 });
  // Answer at once (the caller waits only a few seconds); the work continues in this function's background time.
  after(async () => { await scheduleDiscovery(); await tick(`tick-${Date.now().toString(36)}`, 2); });
  return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
}
export const GET = handle;
export const POST = handle;
