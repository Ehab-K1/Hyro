import { timingSafeEqual } from 'node:crypto';
import { tick, enqueue } from '@/lib/queue';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const ok = (got: string | null, want?: string) => {
  if (!got || !want) return false;
  const a = Buffer.from(got), b = Buffer.from(`Bearer ${want}`);
  return a.length === b.length && timingSafeEqual(a, b);
};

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
  const auth = req.headers.get('authorization');
  if (!ok(auth, process.env.WORKER_SECRET) && !ok(auth, process.env.CRON_SECRET)) return new Response('Not found', { status: 404 });
  await scheduleDiscovery();
  const n = await tick(`tick-${Date.now().toString(36)}`, 2);
  return Response.json({ ok: true, ran: n }, { headers: { 'cache-control': 'no-store' } });
}
export const GET = handle;
export const POST = handle;
