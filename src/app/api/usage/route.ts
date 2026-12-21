import { route, body } from '@/lib/http';
import { supabaseAdmin } from '@/lib/supabase/admin';

/** Anonymous-shape interface counters (which buttons get used), so Hyro can learn what to simplify. No content. */
export const POST = route(async ({ user, req }) => {
  const { counts } = await body<{ counts: Record<string, number> }>(req, 4000);
  const clean = Object.fromEntries(Object.entries(counts ?? {}).filter(([k, v]) => /^[a-z_]{2,40}$/.test(k) && Number.isInteger(v) && v > 0 && v < 1000).slice(0, 40));
  if (Object.keys(clean).length) await supabaseAdmin().from('usage_records').insert({ user_id: user.id, kind: 'ui_action', meta: clean } as never);
  return { ok: true };
});
