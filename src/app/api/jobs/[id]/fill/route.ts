import { route, HttpError, rateLimit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { startNow } from '@/lib/queue';

export const maxDuration = 300;

/** "Fill with Hyro": a sealed cloud browser fills the form and stops for approval before Submit. */
export const POST = route(async ({ user, params }) => {
  const sb = await supabaseServer();
  const { data: s } = await sb.from('user_settings').select('mode,paused').maybeSingle();
  if ((s as any)?.paused) throw new HttpError(409, 'Hyro is paused. Resume it first.');
  if ((s as any)?.mode === 'manual') throw new HttpError(409, 'You chose Manual mode, so Hyro does not fill forms. Change it in Settings.');
  const { data: j } = await sb.from('jobs').select('id,content,stage').eq('id', params.id).maybeSingle();
  if (!j) throw new HttpError(404, 'Not found');
  if (!(j as any).content) throw new HttpError(409, 'Prepare the package first');
  if (!process.env.VERCEL && !process.env.VERCEL_OIDC_TOKEN && !process.env.VERCEL_TOKEN) throw new HttpError(503, 'Form filling runs only in the deployed app');
  await rateLimit(user.id, 'ui:fill', 12, 86400);
  return startNow(user.id, 'fill_application', { jobId: params.id, idem: `fill:${params.id}` });
});
