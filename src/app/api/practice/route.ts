import { route, body, HttpError, rateLimit, UUID } from '@/lib/http';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadBundle, factText } from '@/lib/profile';
import { claude } from '@/lib/ai/gateway';
import { UNTRUSTED } from '@/lib/ai/prompts';

/** Mock interview. The interviewer instructions and the candidate's facts are added here, never sent by the browser. */
export const POST = route(async ({ user, req }) => {
  const b = await body<{ jobId: string; messages: { role: 'user' | 'assistant'; content: string }[] }>(req, 60_000);
  if (!UUID.test(String(b.jobId))) throw new HttpError(400, 'Bad request');
  const msgs = (b.messages ?? []).slice(-16).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content.slice(0, 3000) }));
  await rateLimit(user.id, 'ui:practice', 60, 3600);
  const { data: j } = await supabaseAdmin().from('jobs').select('company,title,summary').eq('id', b.jobId).eq('user_id', user.id).maybeSingle();
  if (!j) throw new HttpError(404, 'Not found');
  const bundle = await loadBundle(user.id);
  const system = `You are a sharp, friendly interviewer at ${(j as any).company} hiring for "${(j as any).title}". Run a realistic first-round mock interview. Ask ONE question at a time. After each answer give two lines of direct feedback (what landed, what to tighten, using the candidate's real facts), then ask the next question. Mix behavioural, role-specific and motivation questions. After 6 questions give a 4-line overall verdict. Never invent facts about the candidate.\nCandidate facts:\n${factText(bundle)}\nJob summary: ${(j as any).summary || (j as any).title}\n${UNTRUSTED}`;
  const conv = msgs.length && msgs[0].role === 'user' ? msgs : [{ role: 'user' as const, content: 'Start now with a one-line welcome and question 1.' }, ...msgs];
  const r = await claude({ userId: user.id, purpose: 'practice', system, messages: conv, maxTokens: 900, model: process.env.AI_MODEL_FAST || 'anthropic/claude-haiku-5.5' });
  return { text: r.text };
});
