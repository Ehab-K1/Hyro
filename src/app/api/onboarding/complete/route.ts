import { route, body, HttpError, audit } from '@/lib/http';
import { ProfileInput, writeProfile } from '@/lib/importer';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const POST = route(async ({ user, req }) => {
  const b = await body<{ input: unknown; accept: { terms: boolean; privacy: boolean; ai: boolean }; mode?: 'manual' | 'assisted' }>(req, 300_000);
  if (!b.accept?.terms || !b.accept?.privacy || !b.accept?.ai) throw new HttpError(400, 'Please accept the terms, the privacy notice and AI processing to continue');
  const parsed = ProfileInput.safeParse(b.input);
  if (!parsed.success) throw new HttpError(400, 'Some answers need another look: ' + parsed.error.issues.slice(0, 3).map((i) => i.path.join('.')).join(', '));
  await writeProfile(user.id, parsed.data, 'onboarding');
  const a = supabaseAdmin(); const v = '2026-12-21';
  await a.from('consents').insert([{ kind: 'terms' }, { kind: 'privacy' }, { kind: 'ai_processing' }].map((c) => ({ ...c, user_id: user.id, version: v, granted: true })) as never);
  await a.from('profiles').update({ onboarding: { done: true, at: new Date().toISOString() }, mission_start: new Date().toISOString().slice(0, 10) } as never).eq('user_id', user.id);
  if (b.mode === 'manual' || b.mode === 'assisted') await a.from('user_settings').update({ mode: b.mode } as never).eq('user_id', user.id);
  await a.from('activity_events').insert({ user_id: user.id, kind: 'system', text: 'Set up Hyro: profile and preferences saved' } as never);
  await audit(user.id, 'onboarding.completed', { req });
  return { ok: true };
});
