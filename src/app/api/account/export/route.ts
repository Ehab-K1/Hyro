import { route, audit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';

const TABLES = ['profiles', 'career_preferences', 'user_settings', 'experiences', 'facts', 'education', 'skills', 'certifications', 'projects', 'employers', 'jobs', 'applications', 'application_answers', 'job_events', 'contacts', 'outreach_messages', 'interviews', 'offers', 'activity_events', 'feedback', 'strategy_reviews', 'consents', 'notifications', 'automation_permissions', 'connections', 'approvals', 'usage_records'];

/** Everything Hyro stores about the signed-in user, as JSON (document files are listed; download each from Documents). */
export const GET = route(async ({ user, req }) => {
  const sb = await supabaseServer();
  const out: Record<string, unknown> = { format: 'hyro-v2-export', exportedAt: new Date().toISOString(), account: { email: user.email } };
  for (const t of TABLES) out[t] = (await sb.from(t).select('*').limit(10000)).data ?? [];
  out.documents = (await sb.from('documents').select('id,kind,original_name,mime,size_bytes,status,scan_status,created_at').limit(1000)).data ?? [];
  await audit(user.id, 'account.exported', { req });
  return new Response(JSON.stringify(out, null, 1), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="hyro-export-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
});
