import { route } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { jobToV1, contactToV1 } from '@/lib/v1map';
import { REGISTRY } from '@/lib/automation/registry';

export const dynamic = 'force-dynamic';

const LABEL: Record<string, string> = { pipeline: 'Application package', evaluate: 'Scoring', discover: 'Discovery', prep: 'Interview prep', fill_application: 'Form filling', submit_application: 'Submission', review: 'Strategy review' };

/** Everything the interface shows, read with the signed-in user's own session (RLS applies to every row). */
export const GET = route(async ({ user, req }) => {
  const sb = await supabaseServer();
  const since = new URL(req.url).searchParams.get('since');
  const jobsQ = sb.from('jobs').select('*').order('updated_at', { ascending: false }).limit(1000);
  if (since && !Number.isNaN(Date.parse(since))) jobsQ.gt('updated_at', since);
  const [profile, prefs, settings, perm, jobs, ids, contacts, activity, feedback, runs, reviews, approvals, expCount, factors, schools] = await Promise.all([
    sb.from('profiles').select('*').maybeSingle(), sb.from('career_preferences').select('*').maybeSingle(), sb.from('user_settings').select('*').maybeSingle(),
    sb.from('automation_permissions').select('autopilot_enabled,rules,enabled_at').maybeSingle(), jobsQ, sb.from('jobs').select('id').limit(2000),
    sb.from('contacts').select('*').limit(2000), sb.from('activity_events').select('*').order('at', { ascending: false }).limit(80),
    sb.from('feedback').select('*').order('at', { ascending: false }).limit(60),
    sb.from('background_jobs').select('id,kind,job_id,status,summary,error,payload,created_at,updated_at').order('created_at', { ascending: false }).limit(40),
    sb.from('strategy_reviews').select('*').order('at', { ascending: false }).limit(5),
    sb.from('approvals').select('id,kind,job_id,title,what_happened,why_needed,recommended,after,est_seconds,payload,created_at').eq('status', 'pending').order('created_at').limit(50),
    sb.from('experiences').select('organization,title', { count: 'exact' }).order('sort_order').limit(30), sb.auth.mfa.listFactors(),
    sb.from('education').select('institution').limit(10),
  ]);
  const J = (jobs.data ?? []) as Record<string, any>[];
  const evQ = J.length ? await sb.from('job_events').select('job_id,at,text').in('job_id', J.map((j) => j.id)).order('at').limit(5000) : { data: [] };
  const byJob = new Map<string, any[]>();
  for (const e of (evQ.data ?? []) as any[]) (byJob.get(e.job_id) ?? byJob.set(e.job_id, []).get(e.job_id)!).push(e);
  const bg = (runs.data ?? []) as Record<string, any>[];
  const active: Record<string, string> = {};
  for (const r of bg) if (r.job_id && ['queued', 'running'].includes(r.status)) active[r.job_id] = r.status;
  const p = (profile.data ?? {}) as Record<string, any>, pr = (prefs.data ?? {}) as Record<string, any>, st = (settings.data ?? {}) as Record<string, any>;
  const last = (k: string) => bg.find((r) => r.kind === k && r.status === 'completed')?.updated_at;
  const automations = [
    { name: 'Job discovery (3 times a day)', status: st.paused ? 'blocked' : last('discover') ? 'running' : 'configured', note: st.paused ? 'Paused by you' : `At ${(st.discovery_schedule ?? []).join(', ')} your time`, last: last('discover') },
    { name: 'Application packages', status: last('pipeline') ? 'completed' : 'configured', note: 'Runs on the server; each step saves as it finishes', last: last('pipeline') },
    { name: 'Form filling: Greenhouse', status: 'configured', note: 'Sealed cloud browser. Tested on a mock form only; always asks before Submit' },
    { name: 'Form filling: Lever, Ashby, Workday, others', status: 'planned', note: 'Hyro prepares everything; you submit' },
    { name: 'Email status tracking', status: 'planned', note: 'Needs a connected job inbox' },
  ];
  return {
    serverTime: new Date().toISOString(), partial: !!since,
    user: { email: user.email, aal: user.aal, mfa: ((factors.data?.totp ?? []) as { status: string }[]).some((f) => f.status === 'verified') },
    profile: {
      name: p.display_name || '', fullName: p.full_name || '', city: p.city || '', region: p.region || '', country: p.country || 'CA', currency: p.currency || 'CAD',
      experienceMode: p.experience_mode || 'standard', onboarding: { ...(p.onboarding ?? {}), done: !!p.onboarding?.done }, hasFactBank: (expCount.count ?? 0) > 0,
      background: { orgs: ((expCount.data ?? []) as any[]).filter((x) => x.organization && !/founder|owner|self.employed|freelance/i.test(x.title ?? '')).map((x) => x.organization), schools: ((schools.data ?? []) as any[]).map((x) => x.institution).filter(Boolean) },
      prefs: { floorOTE: pr.min_total_comp ?? null, targetOTE: pr.target_total_comp ?? null, minBase: pr.min_base ?? null, families: [...(pr.role_families ?? []), ...(pr.target_roles ?? [])], modes: pr.work_modes ?? [], commute: pr.max_commute_min ?? null, currency: pr.comp_currency || 'CAD' },
    },
    settings: {
      mode: st.mode || 'assisted', paused: !!st.paused, dailyLimit: st.daily_prepare_limit ?? 5, threshold: st.prepare_threshold ?? 75, missionStart: p.mission_start || null,
      accountCreation: st.account_creation_policy || 'ask', autopilotAllowed: !!(perm.data as any)?.autopilot_enabled, automations, next: (st.discovery_schedule ?? []).map((t: string) => ({ when: t, text: 'Discovery run' })),
    },
    jobs: J.map((j) => jobToV1(j, byJob.get(j.id) ?? [])), jobIds: ((ids.data ?? []) as { id: string }[]).map((x) => x.id),
    contacts: ((contacts.data ?? []) as Record<string, any>[]).map(contactToV1),
    activity: ((activity.data ?? []) as any[]).map((a) => ({ id: a.id, at: a.at, text: a.text, kind: a.kind, jobId: a.job_id })),
    feedback: ((feedback.data ?? []) as any[]).map((f) => ({ id: f.id, at: f.at, text: f.text, area: f.area, status: f.status, response: f.response })),
    runs: bg.map((r) => ({ id: r.id, at: r.updated_at, kind: LABEL[r.kind] ?? r.kind, status: r.status, summary: r.summary || (r.error ? 'Stopped: ' + String(r.error).slice(0, 120) : '') })),
    reviews: (reviews.data ?? []) as any[], approvals: (approvals.data ?? []) as any[], active,
    capabilities: Object.fromEntries(Object.entries(REGISTRY).map(([k, v]) => [k, { name: v.name, formPreparation: v.formPreparation, automatedSubmission: v.automatedSubmission, notes: v.notes }])),
  };
});
