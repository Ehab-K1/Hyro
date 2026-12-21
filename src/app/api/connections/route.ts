import { route, body, HttpError, audit, UUID } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

/**
 * Hyro Connect (v2.0): records which portal accounts exist and how they are signed in to.
 * It stores no passwords, tokens or cookies; signing in is always done by the user or their password manager.
 */
export const GET = route(async () => {
  const sb = await supabaseServer();
  const { data } = await sb.from('connections').select('id,service,portal,domain,account_email,auth_method,status,last_used_at,created_at').order('created_at');
  return { connections: data ?? [] };
});
export const POST = route(async ({ user, req }) => {
  const b = await body<{ service: string; portal?: string; domain?: string; accountEmail?: string; method?: string }>(req);
  const domain = String(b.domain ?? '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new HttpError(400, 'Enter the portal’s web address, e.g. company.wd3.myworkdayjobs.com');
  const method = ['user_assisted', 'password_manager', 'oauth'].includes(String(b.method)) ? b.method : 'user_assisted';
  const r = await supabaseAdmin().from('connections').upsert({ user_id: user.id, service: String(b.service || 'other').slice(0, 40), portal: String(b.portal ?? '').slice(0, 120) || null, domain, account_email: String(b.accountEmail ?? '').slice(0, 200) || null, auth_method: method, status: 'connected' } as never, { onConflict: 'user_id,service,domain,account_email' });
  if (r.error) throw new HttpError(400, 'Could not save');
  await audit(user.id, 'connection.added', { req, meta: { service: b.service, domain } });
  return { ok: true };
});
export const DELETE = route(async ({ user, req }) => {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!UUID.test(id)) throw new HttpError(400, 'Bad request');
  const sb = await supabaseServer();
  await sb.from('connections').delete().eq('id', id);
  await audit(user.id, 'connection.removed', { req, target: id });
  return { ok: true };
});
