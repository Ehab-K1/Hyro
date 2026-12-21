import { route, body, HttpError, rateLimit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { startNow } from '@/lib/queue';
import { detectPlatform } from '@/lib/postings';
import type { Block } from '@/lib/ai/gateway';

export const maxDuration = 300;

/** Paste a link, a description or up to three screenshots: Hyro creates the job and starts the workflow. */
export const POST = route(async ({ user, req }) => {
  const b = await body<{ text?: string; images?: { media_type: string; data: string }[] }>(req, 9_000_000);
  await rateLimit(user.id, 'ui:add_job', 40, 3600);
  const t = String(b.text ?? '').trim().slice(0, 30000);
  const images: Block[] = (b.images ?? []).slice(0, 3).filter((i) => ['image/png', 'image/jpeg', 'image/webp'].includes(i.media_type) && typeof i.data === 'string' && i.data.length < 2_800_000)
    .map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } }));
  if (!t && !images.length) throw new HttpError(400, 'Paste a job link, description or screenshot first');
  const m = t.match(/https:\/\/[^\s<>"]+/i);
  const url = m ? m[0].replace(/[).,]+$/, '') : '';
  if (/^http:\/\//i.test(t) && !url) throw new HttpError(400, 'Use the https:// link of the posting');
  const isUrl = !!url && t.replace(m![0], '').trim().length < 300;
  const sb = await supabaseServer();
  if (url) {
    const { data: dup } = await sb.from('jobs').select('id').or(`url.eq.${JSON.stringify(url)},apply_url.eq.${JSON.stringify(url)}`).limit(1).maybeSingle();
    if (dup) return { id: (dup as { id: string }).id, duplicate: true };
  }
  let host = ''; try { host = url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { /* ignore */ }
  const ins = await sb.from('jobs').insert({
    user_id: user.id, company: host ? host.split('.')[0].replace(/^\w/, (c) => c.toUpperCase()) : 'New job', title: 'Reading the posting…', url,
    jd_text: isUrl ? '' : t, source: url ? host || 'Link' : images.length ? 'Screenshot' : 'Pasted', stage: 'discovered', platform: url ? detectPlatform(url).platform : null,
    progress: { done: [], running: 'extract' },
  } as never).select('id').single();
  if (ins.error) throw new HttpError(400, 'Could not add this job');
  const id = (ins.data as { id: string }).id;
  await sb.from('job_events').insert({ user_id: user.id, job_id: id, kind: 'you', text: 'Added by you' } as never);
  await startNow(user.id, 'pipeline', { jobId: id, idem: `pipeline:${id}`, images, payload: { full: true } });
  return { id, duplicate: false };
});
