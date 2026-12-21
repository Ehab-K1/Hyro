import { route, body, HttpError } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { startNow } from '@/lib/queue';

export const maxDuration = 300;

/** Prepare (full) or just score (full=false) a job. Safe to press twice: the queue key de-duplicates. */
export const POST = route(async ({ user, req, params }) => {
  const { full = true } = await body<{ full?: boolean }>(req);
  const sb = await supabaseServer();
  const { data: j } = await sb.from('jobs').select('id,progress').eq('id', params.id).maybeSingle();
  if (!j) throw new HttpError(404, 'Not found');
  const pr = (j as any).progress ?? {};
  await sb.from('jobs').update({ progress: { ...pr, error: '', failed: '', running: 'queued' } } as never).eq('id', params.id);
  const kind = full ? 'pipeline' : 'evaluate';
  return startNow(user.id, kind, { jobId: params.id, idem: `${kind}:${params.id}`, payload: { full } });
});
