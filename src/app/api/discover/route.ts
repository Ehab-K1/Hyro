import { route, body, HttpError, rateLimit } from '@/lib/http';
import { searchRoles } from '@/lib/discovery';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const maxDuration = 120;

export const POST = route(async ({ user, req }) => {
  const { query } = await body<{ query: string }>(req);
  const q = String(query ?? '').trim().slice(0, 300);
  if (!q) throw new HttpError(400, 'Say what to look for');
  await rateLimit(user.id, 'ui:discover', 12, 3600);
  const jobs = await searchRoles(user.id, q);
  await supabaseAdmin().from('activity_events').insert({ user_id: user.id, kind: 'hyro', text: `Searched “${q.slice(0, 80)}”: ${jobs.length} open postings` } as never);
  return { jobs };
});
