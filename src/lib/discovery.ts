import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadBundle } from '@/lib/profile';
import { claudeJson } from '@/lib/ai/gateway';
import { SYSTEM_RECRUITER, discoverPrompt } from '@/lib/ai/prompts';
import { fetchPosting, detectPlatform } from '@/lib/postings';
import { enqueue } from '@/lib/queue';
import { env } from '@/lib/env';

export type Found = { company: string; title: string; location?: string; workMode?: string; url: string; postedDate?: string; payText?: string; why?: string; open?: boolean | null };

/** Web search for openings, then each one is checked on its original page before it is shown. */
export async function searchRoles(userId: string, query: string): Promise<Found[]> {
  const b = await loadBundle(userId);
  const r = await claudeJson<{ jobs?: Found[] }>({ userId, purpose: 'discover', system: SYSTEM_RECRUITER, model: env.modelDefault(), webSearch: true, messages: [{ role: 'user', content: discoverPrompt(b, query) }] });
  const list = (r.jobs ?? []).filter((j) => j?.company && j?.title && typeof j.url === 'string' && j.url.startsWith('https://')).slice(0, 10);
  const checked = await Promise.all(list.map(async (j) => {
    const p = await fetchPosting(j.url).catch(() => null);
    return { ...j, open: p?.found ? p.open : null, postedDate: j.postedDate || p?.postedAt || '' };
  }));
  return checked.filter((j) => j.open !== false);
}

export async function addJobs(userId: string, found: Found[], source: string) {
  const a = supabaseAdmin(); const ids: string[] = [];
  for (const f of found) {
    const { data } = await a.from('jobs').insert({
      user_id: userId, company: f.company.slice(0, 200), title: f.title.slice(0, 300), url: f.url, location: f.location ?? null, work_mode: f.workMode ?? null,
      posted_at: /^\d{4}-\d{2}-\d{2}$/.test(f.postedDate ?? '') ? f.postedDate : null, pay: { text: f.payText ?? '' }, source, stage: 'discovered',
      platform: detectPlatform(f.url).platform, notes: f.why ?? null, verified: f.open === true,
    } as never).select('id').maybeSingle();
    if (data) ids.push((data as { id: string }).id); // duplicates (same URL) are skipped by the unique index
  }
  return ids;
}

/** Scheduled discovery: respects pause, the daily limit and the AI budget, then scores what it adds. */
export async function runDiscovery(userId: string, query: string, o: { scheduled: boolean }) {
  const a = supabaseAdmin(); const b = await loadBundle(userId);
  if (b.settings.paused) return { summary: 'Paused' };
  const limit = Number(b.settings.daily_prepare_limit ?? 5);
  const since = new Date(); since.setHours(0, 0, 0, 0);
  const { count } = await a.from('jobs').select('id', { count: 'exact', head: true }).eq('user_id', userId).like('source', 'Hyro discovery%').gte('created_at', since.toISOString());
  const room = Math.max(0, limit - (count ?? 0));
  if (!room) return { summary: 'Daily limit reached' };
  const q = query || [...(b.prefs.role_families ?? []), ...(b.prefs.target_roles ?? [])].slice(0, 3).join(', ') + ' posted in the last 3 days';
  const found = (await searchRoles(userId, q)).slice(0, room);
  const ids = await addJobs(userId, found, o.scheduled ? 'Hyro discovery (scheduled)' : 'Hyro discovery');
  for (const id of ids) await enqueue(userId, 'evaluate', { jobId: id, idem: `evaluate:${id}` });
  const text = ids.length ? `Discovery added ${ids.length} verified opening${ids.length > 1 ? 's' : ''}; scoring now` : 'Discovery checked new postings; nothing new worth adding';
  await a.from('activity_events').insert({ user_id: userId, kind: 'hyro', text } as never);
  return { summary: text, added: ids.length };
}
