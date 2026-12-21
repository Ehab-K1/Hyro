import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { runPipeline } from '@/lib/pipeline';
import type { Block } from '@/lib/ai/gateway';

export type Kind = 'pipeline' | 'evaluate' | 'discover' | 'prep' | 'fill_application' | 'submit_application' | 'review';
type Row = { id: string; user_id: string; kind: Kind; job_id: string | null; payload: Record<string, any>; attempts: number; max_attempts: number };

/** Adds work to the durable queue. The idempotency key stops double-taps creating duplicate work. */
export async function enqueue(userId: string, kind: Kind, o: { jobId?: string; payload?: Record<string, unknown>; idem?: string; runAfter?: Date } = {}) {
  const a = supabaseAdmin();
  const row = { user_id: userId, kind, job_id: o.jobId ?? null, payload: o.payload ?? {}, idempotency_key: o.idem ?? null, run_after: (o.runAfter ?? new Date()).toISOString() };
  const ins = await a.from('background_jobs').insert(row as never).select('*').single();
  if (ins.error) {
    if (ins.error.code === '23505' && o.idem) {
      const ex = await a.from('background_jobs').select('*').eq('user_id', userId).eq('idempotency_key', o.idem).in('status', ['queued', 'running', 'waiting_user']).maybeSingle();
      return { row: ex.data as unknown as Row, duplicate: true };
    }
    throw new Error('enqueue failed');
  }
  return { row: ins.data as Row, duplicate: false };
}

/** Marks a queued row as running for this process (so an inline run and the cron tick never both execute it). */
export async function claimOne(id: string, worker: string) {
  const { data } = await supabaseAdmin().from('background_jobs').update({ status: 'running', locked_at: new Date().toISOString(), locked_by: worker } as never)
    .eq('id', id).eq('status', 'queued').select('*').maybeSingle();
  return data as Row | null;
}

export async function execute(row: Row, extras: { images?: Block[] } = {}) {
  const a = supabaseAdmin();
  const finish = (patch: Record<string, unknown>) => a.from('background_jobs').update({ ...patch, locked_at: null, locked_by: null } as never).eq('id', row.id);
  try {
    const { data: s } = await a.from('user_settings').select('paused').eq('user_id', row.user_id).maybeSingle();
    if ((s as any)?.paused && ['pipeline', 'discover', 'fill_application', 'submit_application'].includes(row.kind)) {
      await finish({ status: 'cancelled', summary: 'Paused by you' }); return;
    }
    let result: unknown = null; let summary = '';
    switch (row.kind) {
      case 'pipeline': case 'evaluate':
        result = await runPipeline(row.user_id, row.job_id!, { full: row.kind === 'pipeline' && row.payload.full !== false, images: extras.images });
        summary = row.kind === 'pipeline' ? 'Package prepared' : 'Job evaluated'; break;
      case 'fill_application': case 'submit_application': {
        const { runApplication } = await import('@/lib/automation/runner');
        result = await runApplication(row.user_id, row.job_id!, { submit: row.kind === 'submit_application', approvalId: row.payload.approvalId });
        summary = (result as any)?.summary ?? ''; break;
      }
      case 'discover': {
        const { runDiscovery } = await import('@/lib/discovery');
        result = await runDiscovery(row.user_id, String(row.payload.query ?? ''), { scheduled: !!row.payload.scheduled });
        summary = (result as any)?.summary ?? ''; break;
      }
      default: summary = 'Nothing to do';
    }
    const waiting = (result as any)?.waitingUser;
    await finish({ status: waiting ? 'waiting_user' : 'completed', result: (result ?? {}) as never, summary });
  } catch (e) {
    const attempts = row.attempts + 1;
    const retry = attempts < row.max_attempts && !(e as { status?: number }).status;
    await finish({ status: retry ? 'queued' : 'failed', attempts, error: String((e as Error).message ?? e).slice(0, 300), run_after: new Date(Date.now() + 30_000 * 2 ** attempts).toISOString() });
  }
}

/** Called every minute by pg_cron (and daily by Vercel cron as a fallback). */
export async function tick(worker: string, max = 3) {
  const { data } = await supabaseAdmin().rpc('claim_background_jobs' as never, { p_worker: worker, p_max: max } as never);
  const rows = (data as Row[] | null) ?? [];
  for (const r of rows) await execute(r);
  return rows.length;
}

/**
 * Queues work and starts it right away in this request's background time (Next `after`).
 * If this function instance dies, the row stays in the queue and the minute worker picks it up.
 */
export async function startNow(userId: string, kind: Kind, o: { jobId?: string; payload?: Record<string, unknown>; idem?: string; images?: Block[] } = {}) {
  const { after } = await import('next/server');
  const { row, duplicate } = await enqueue(userId, kind, o);
  if (duplicate) return { id: row?.id, duplicate: true };
  const claimed = await claimOne(row.id, 'inline');
  if (claimed) after(() => execute(claimed, { images: o.images }));
  return { id: row.id, duplicate: false };
}
