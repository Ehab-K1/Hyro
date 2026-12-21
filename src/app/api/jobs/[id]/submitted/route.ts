import { route, body, HttpError } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';

const KINDS = { page: 'Confirmation page seen', email: 'Confirmation email received', hyro: 'Confirmation captured by Hyro', unsure: 'Not sure it went through' } as const;

/** "I submitted it": records evidence atomically (one application per job). Unsure → Verification required. */
export const POST = route(async ({ user, req, params }) => {
  const b = await body<{ kind: keyof typeof KINDS; note?: string }>(req);
  const kind = b.kind in KINDS ? b.kind : 'unsure';
  const sb = await supabaseServer();
  const { error } = await sb.rpc('record_submission', { p_job: params.id, p_evidence: { kind, label: KINDS[kind], note: String(b.note ?? '').slice(0, 300), at: new Date().toISOString(), by: 'user' }, p_method: 'manual' } as never);
  if (error) throw new HttpError(404, 'Not found');
  const { data: j } = await sb.from('jobs').select('company,title').eq('id', params.id).maybeSingle();
  if (j) await sb.from('activity_events').insert({ user_id: user.id, kind: 'you', text: `${kind === 'unsure' ? 'Possibly submitted' : 'Submitted'}: ${(j as any).company} · ${(j as any).title}`, job_id: params.id } as never);
  await sb.from('approvals').update({ status: 'done', resolved_at: new Date().toISOString() } as never).eq('job_id', params.id).eq('status', 'pending').in('kind', ['submit_application', 'human_check']);
  return { ok: kind !== 'unsure' };
});
