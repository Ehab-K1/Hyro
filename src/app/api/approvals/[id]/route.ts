import { route, body, HttpError, audit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { startNow } from '@/lib/queue';

export const maxDuration = 300;

/**
 * One-tap decisions from the Action Center. The approval row is owned by the user (checked through RLS),
 * and approving only authorizes exactly what its payload describes.
 */
export const POST = route(async ({ user, req, params }) => {
  const b = await body<{ decision: 'approve' | 'decline'; answers?: { question: string; answer: string; save?: boolean }[] }>(req, 40_000);
  const sb = await supabaseServer();
  const { data } = await sb.from('approvals').select('*').eq('id', params.id).eq('status', 'pending').maybeSingle();
  const ap = data as Record<string, any> | null;
  if (!ap) throw new HttpError(404, 'This request is no longer waiting');
  const a = supabaseAdmin(); const now = new Date().toISOString();
  if (b.decision !== 'approve') {
    await a.from('approvals').update({ status: 'declined', resolved_at: now } as never).eq('id', ap.id).eq('user_id', user.id);
    await audit(user.id, 'approval.declined', { target: ap.id, req, meta: { kind: ap.kind } });
    return { ok: true };
  }
  if (ap.kind === 'missing_answer') {
    const ans = (b.answers ?? []).filter((x) => x?.question && String(x.answer ?? '').trim()).slice(0, 30);
    if (!ans.length) throw new HttpError(400, 'Answer at least one question');
    await a.from('application_answers').insert(ans.map((x) => ({ user_id: user.id, job_id: ap.job_id, question: String(x.question).slice(0, 500), answer: String(x.answer).slice(0, 2000), reusable: x.save !== false, verified: true })) as never);
    await a.from('approvals').update({ status: 'done', resolved_at: now } as never).eq('id', ap.id).eq('user_id', user.id);
    if (ap.job_id) await startNow(user.id, 'fill_application', { jobId: ap.job_id, idem: `fill:${ap.job_id}:${Date.now()}` });
    return { ok: true, next: 'Filling the form again' };
  }
  if (ap.kind === 'submit_application' && ap.payload?.mode !== 'manual') {
    const { data: s } = await sb.from('user_settings').select('paused').maybeSingle();
    if ((s as any)?.paused) throw new HttpError(409, 'Hyro is paused. Resume it first.');
    await a.from('approvals').update({ status: 'approved', resolved_at: now } as never).eq('id', ap.id).eq('user_id', user.id);
    await audit(user.id, 'approval.submit_application', { target: ap.job_id, req });
    await startNow(user.id, 'submit_application', { jobId: ap.job_id, idem: `submit:${ap.job_id}`, payload: { approvalId: ap.id } });
    return { ok: true, next: 'Submitting once and capturing the confirmation' };
  }
  await a.from('approvals').update({ status: 'done', resolved_at: now } as never).eq('id', ap.id).eq('user_id', user.id);
  return { ok: true };
});
