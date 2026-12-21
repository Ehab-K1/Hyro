import { route, body, HttpError, rateLimit } from '@/lib/http';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadBundle } from '@/lib/profile';
import { claudeJson } from '@/lib/ai/gateway';
import { writerSystem, revisePrompt } from '@/lib/ai/prompts';
import { factGuard } from '@/lib/scoring';

export const maxDuration = 180;

export const POST = route(async ({ user, req, params }) => {
  const { instruction } = await body<{ instruction: string }>(req);
  const inst = String(instruction ?? '').trim().slice(0, 500);
  if (!inst) throw new HttpError(400, 'Say what to change');
  await rateLimit(user.id, 'ui:revise', 30, 3600);
  const a = supabaseAdmin();
  const { data } = await a.from('jobs').select('*').eq('id', params.id).eq('user_id', user.id).maybeSingle();
  const j = data as Record<string, any> | null;
  if (!j?.content) throw new HttpError(404, 'No documents to revise yet');
  const b = await loadBundle(user.id);
  const w = await claudeJson<Record<string, any>>({ userId: user.id, purpose: 'revise', system: writerSystem(b), messages: [{ role: 'user', content: revisePrompt(b, j, inst) }], maxTokens: 7000, timeoutMs: 160_000 });
  const c = structuredClone(j.content);
  if (w.headline) c.resume.headline = w.headline;
  if (w.summary) c.resume.summary = w.summary;
  (w.bullets ?? []).forEach((x: unknown, i: number) => { if (c.resume.roles[i] && Array.isArray(x) && x.length) c.resume.roles[i].bullets = x.filter((s) => typeof s === 'string').slice(0, 6); });
  (w.projectBullets ?? []).forEach((x: unknown, i: number) => { if (c.resume.projects?.[i] && Array.isArray(x) && x.length) c.resume.projects[i].bullets = x.slice(0, 4); });
  if (Array.isArray(w.skills) && w.skills.length) c.resume.skills = w.skills.filter((x: unknown) => Array.isArray(x) && x.length === 2);
  if (w.letter) { if (w.letter.greeting) c.letter.greeting = w.letter.greeting; if (w.letter.hook?.length) c.letter.hook = w.letter.hook.slice(0, 2); if (w.letter.paragraphs?.length) c.letter.paragraphs = w.letter.paragraphs; }
  const all = [c.resume.headline, c.resume.summary, ...c.resume.roles.flatMap((r: any) => r.bullets), ...(c.letter.hook ?? []), ...c.letter.paragraphs].join(' \n ');
  const warnings = factGuard(all, [JSON.stringify(b.facts), JSON.stringify(b.experiences), j.jd_text ?? '', JSON.stringify(j.research ?? {})].join(' '));
  await a.from('jobs').update({ content: c, warnings } as never).eq('id', params.id).eq('user_id', user.id);
  await a.from('job_events').insert({ user_id: user.id, job_id: params.id, kind: 'hyro', text: 'Revised: ' + String(w.changed || inst).slice(0, 300) } as never);
  return { ok: true, changed: w.changed ?? '' };
});
