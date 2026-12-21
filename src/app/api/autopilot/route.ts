import { route, body, HttpError, audit, ipHash } from '@/lib/http';
import { supabaseAdmin } from '@/lib/supabase/admin';

const TEXT = 'I allow Hyro to submit applications for me without asking each time, only on portals Hyro lists as approved for unattended submission, only for jobs that match my rules, and never when a form asks something I have not answered. I can pause or turn this off at any time.';

/** Turning Autopilot on needs a fresh authenticator check (aal2) and an explicit, recorded authorization. */
export const POST = route(async ({ user, req }) => {
  const b = await body<{ enable: boolean; accept?: string; rules?: { minScore?: number; dailyLimit?: number } }>(req);
  const a = supabaseAdmin(); const now = new Date().toISOString();
  if (!b.enable) {
    await a.from('automation_permissions').update({ autopilot_enabled: false } as never).eq('user_id', user.id);
    await a.from('user_settings').update({ mode: 'assisted' } as never).eq('user_id', user.id);
    await a.from('consents').insert({ user_id: user.id, kind: 'automation_autopilot', version: '2026-12-21', granted: false } as never);
    await audit(user.id, 'autopilot.disabled', { req });
    return { ok: true };
  }
  if (b.accept !== TEXT) throw new HttpError(400, 'Read and accept the authorization first');
  const rules = { minScore: Math.max(60, Math.min(100, Number(b.rules?.minScore ?? 85))), dailyLimit: Math.max(1, Math.min(10, Number(b.rules?.dailyLimit ?? 3))), platforms: 'approved_only' };
  await a.from('automation_permissions').update({ autopilot_enabled: true, enabled_at: now, rules, authorization_text: TEXT, authorized_ip_hash: ipHash(req) } as never).eq('user_id', user.id);
  await a.from('consents').insert({ user_id: user.id, kind: 'automation_autopilot', version: '2026-12-21', granted: true, details: { rules } } as never);
  await a.from('user_settings').update({ mode: 'autopilot' } as never).eq('user_id', user.id);
  await audit(user.id, 'autopilot.enabled', { req, meta: { rules } });
  return { ok: true, text: TEXT };
}, { aal2: true });

export const GET = route(async () => ({ text: TEXT }));
