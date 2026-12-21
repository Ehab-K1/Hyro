import { route, HttpError, rateLimit } from '@/lib/http';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadBundle } from '@/lib/profile';
import { claudeJson } from '@/lib/ai/gateway';
import { SYSTEM_RECRUITER, prepPrompt } from '@/lib/ai/prompts';

export const maxDuration = 180;

export const POST = route(async ({ user, params }) => {
  await rateLimit(user.id, 'ui:prep', 10, 3600);
  const a = supabaseAdmin();
  const { data } = await a.from('jobs').select('*').eq('id', params.id).eq('user_id', user.id).maybeSingle();
  if (!data) throw new HttpError(404, 'Not found');
  const b = await loadBundle(user.id);
  const p = await claudeJson<Record<string, any>>({ userId: user.id, purpose: 'prep', system: SYSTEM_RECRUITER, messages: [{ role: 'user', content: prepPrompt(b, data as any) }], maxTokens: 8000, timeoutMs: 160_000 });
  await a.from('jobs').update({ prep: { ...p, at: new Date().toISOString() } } as never).eq('id', params.id).eq('user_id', user.id);
  await a.from('job_events').insert({ user_id: user.id, job_id: params.id, kind: 'hyro', text: 'Interview prep pack built' } as never);
  return { ok: true };
});
