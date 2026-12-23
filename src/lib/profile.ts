import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';

export type Bundle = Awaited<ReturnType<typeof loadBundle>>;

/** Everything Hyro knows about one user, read with the service role but always filtered to that user. */
export async function loadBundle(userId: string) {
  const a = supabaseAdmin();
  const q = <T>(p: PromiseLike<{ data: T | null }>) => p.then((r) => r.data);
  const [profile, prefs, settings, experiences, facts, education, skills, certifications, projects, answers] = await Promise.all([
    q(a.from('profiles').select('*').eq('user_id', userId).maybeSingle()),
    q(a.from('career_preferences').select('*').eq('user_id', userId).maybeSingle()),
    q(a.from('user_settings').select('*').eq('user_id', userId).maybeSingle()),
    q(a.from('experiences').select('*').eq('user_id', userId).order('sort_order')),
    q(a.from('facts').select('*').eq('user_id', userId).order('sort_order')),
    q(a.from('education').select('*').eq('user_id', userId).order('sort_order')),
    q(a.from('skills').select('*').eq('user_id', userId)),
    q(a.from('certifications').select('*').eq('user_id', userId)),
    q(a.from('projects').select('*').eq('user_id', userId).order('sort_order')),
    q(a.from('application_answers').select('question,answer').eq('user_id', userId).eq('reusable', true).limit(40)),
  ]);
  return {
    profile: (profile ?? {}) as Record<string, any>,
    prefs: (prefs ?? {}) as Record<string, any>,
    settings: (settings ?? {}) as Record<string, any>,
    experiences: (experiences ?? []) as Record<string, any>[],
    // Removed, private and unsettled facts never reach a prompt.
    facts: ((facts ?? []) as Record<string, any>[]).filter((f) => (f.status ?? 'active') === 'active' && f.basis !== 'ai_suggestion' && (f.use_rule ?? 'applications') === 'applications'),
    education: (education ?? []) as Record<string, any>[],
    skills: (skills ?? []) as Record<string, any>[],
    certifications: (certifications ?? []) as Record<string, any>[],
    projects: (projects ?? []) as Record<string, any>[],
    answers: (answers ?? []) as { question: string; answer: string }[],
  };
}

/**
 * The fact bank as plain text for prompts. Contact details are left out on purpose:
 * the model never needs them (documents add them afterwards from the profile).
 */
export function factText(b: Bundle): string {
  const L: string[] = [];
  const p = b.profile;
  L.push(`CANDIDATE (first name only): ${p.display_name || 'the candidate'}`);
  if (p.career_stage) L.push(`Career stage: ${p.career_stage}`);
  if (p.country) L.push(`Based in: ${[p.city, p.region, p.country].filter(Boolean).join(', ')}`);
  if (b.prefs.role_families?.length || b.prefs.target_roles?.length) L.push(`Targets: ${[...(b.prefs.role_families ?? []), ...(b.prefs.target_roles ?? [])].join(', ')}`);
  L.push('', 'WORK HISTORY (titles and dates are fixed; never change them)');
  for (const x of b.experiences) {
    L.push(`- ${x.title} | ${x.organization} | ${x.display_dates || [x.start_date, x.end_date].filter(Boolean).join(' – ')}${x.description ? ' | ' + x.description : ''}`);
    for (const f of b.facts.filter((f) => f.experience_id === x.id && f.kind !== 'not_on_record')) L.push(`  • ${f.text}${partNote(f)}`);
  }
  const metrics = b.facts.filter((f) => f.kind === 'metric');
  if (metrics.length) { L.push('', 'NUMBERS (the only figures that may be cited)'); metrics.forEach((f, i) => L.push(`${i}: ${f.metric_value} — ${f.metric_label}${f.text && f.text !== f.metric_label ? ' (' + f.text + ')' : ''}`)); }
  const general = b.facts.filter((f) => !f.experience_id && !['metric', 'not_on_record'].includes(f.kind));
  if (general.length) { L.push('', 'OTHER FACTS'); general.forEach((f) => L.push(`- ${f.text}`)); }
  if (b.projects.length) { L.push('', 'PROJECTS'); b.projects.forEach((x) => L.push(`- ${x.title}${x.organization ? ' | ' + x.organization : ''}${x.dates ? ' | ' + x.dates : ''}: ${x.description ?? ''}`)); }
  if (b.education.length) {
    L.push('', 'EDUCATION (exact wording; never present in-progress study as completed)');
    b.education.forEach((e) => L.push(`- ${e.credential} | ${e.institution}${e.location ? ' | ' + e.location : ''} | status: ${e.status}${e.expected_date ? ' (expected ' + e.expected_date + ')' : ''}${e.detail ? ' | ' + e.detail : ''}`));
  }
  if (b.certifications.length) {
    L.push('', 'CERTIFICATIONS AND LICENCES');
    b.certifications.forEach((c) => L.push(`- ${c.name}${c.issuer ? ' (' + c.issuer + ')' : ''}: ${c.verified ? 'verified by the candidate' : 'NOT verified — do not claim'}${c.regulated ? ', regulated licence' : ''}`));
  }
  if (b.skills.length) {
    L.push('', 'SKILLS');
    const by: Record<string, string[]> = {};
    b.skills.forEach((s) => (by[s.category] ??= []).push(s.name));
    Object.entries(by).forEach(([k, v]) => L.push(`- ${k}: ${v.join(', ')}`));
  }
  const nor = b.facts.filter((f) => f.kind === 'not_on_record');
  if (nor.length) { L.push('', 'NOT ON RECORD (never claim these)'); nor.forEach((f) => L.push(`- ${f.text}`)); }
  if (p.voice_notes) L.push('', 'HOW THEY WANT TO SOUND', p.voice_notes);
  return L.join('\n');
}

/** Tells the writer how far a fact goes, in the person's own terms. */
const partNote = (f: Record<string, any>) => {
  const n = [f.part === 'helped' ? 'they helped; never say led or managed' : f.part === 'took_part' ? 'they took part only' : '', f.state === 'ongoing' ? 'still in progress' : f.state === 'planned' ? 'a plan, not done' : f.state === 'practice' ? 'practice, not real work' : ''].filter(Boolean);
  return n.length ? ` [${n.join('; ')}]` : '';
};

/** Preferences as compact JSON for prompts (no contact details). */
export function prefLine(b: Bundle) {
  const p = b.prefs; const pr = b.profile;
  return JSON.stringify({
    country: pr.country, currency: p.comp_currency || pr.currency, minTotalComp: p.min_total_comp ?? null,
    targetTotalComp: p.target_total_comp ?? null, minBase: p.min_base ?? null, compPeriod: p.comp_period,
    commission: p.commission_preference ?? null, workModes: p.work_modes, maxCommuteMin: p.max_commute_min ?? null,
    from: [pr.city, pr.region].filter(Boolean).join(', ') || null, employmentTypes: p.employment_types,
    roleFamilies: p.role_families, targetRoles: p.target_roles, industries: p.industries, excluded: p.excluded_employers,
    workAuthorization: Object.keys(p.work_authorization ?? {}).length ? p.work_authorization : 'unknown — never assume',
    startAvailability: p.start_availability ?? 'unknown', toolExperience: p.tool_experience, languages: p.languages,
    notes: p.notes ?? '',
  });
}

export function floorOf(b: Bundle) { return Number(b.prefs.min_total_comp ?? 0) || null; }
export function targetOf(b: Bundle) { return Number(b.prefs.target_total_comp ?? 0) || (floorOf(b) ? Math.round(floorOf(b)! * 1.35) : null); }
