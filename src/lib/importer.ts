import 'server-only';
import { cleanMutuals, cleanProfile } from '@/lib/people-clean';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase/admin';

const s = (n: number) => z.string().trim().max(n);
const arr = <T extends z.ZodTypeAny = z.ZodString>(n: number, inner?: T) => z.array((inner ?? s(200)) as T).max(n).default([]);

export const ProfileInput = z.object({
  profile: z.object({
    displayName: s(80).default(''), fullName: s(120).default(''), headline: s(200).default(''),
    contact: z.array(z.object({ text: s(200), link: s(400).optional(), kind: s(20).optional() })).max(8).default([]),
    country: z.string().length(2).default('CA'), region: s(80).default(''), city: s(80).default(''),
    currency: z.string().length(3).default('CAD'), timezone: s(60).default('America/Toronto'), locale: s(20).default('en-CA'),
    careerStage: z.enum(['student', 'intern', 'new_grad', 'entry', 'experienced', 'career_changer', 'manager', 'executive', 'freelancer', 'contractor', 'returning']).optional(),
    industries: arr(20, s(80)), experienceMode: z.enum(['focus', 'standard', 'advanced']).default('standard'),
    voiceNotes: s(2000).default(''), documentRules: z.record(z.string(), z.unknown()).default({}),
  }),
  prefs: z.object({
    roleFamilies: arr(20, s(80)), targetRoles: arr(30, s(120)), excludedRoles: arr(30, s(120)), industries: arr(20, s(80)),
    excludedEmployers: arr(50, s(120)), minTotalComp: z.number().nonnegative().nullable().default(null), targetTotalComp: z.number().nonnegative().nullable().default(null),
    minBase: z.number().nonnegative().nullable().default(null), compCurrency: z.string().length(3).default('CAD'), compPeriod: z.enum(['year', 'month', 'hour']).default('year'),
    commissionPreference: z.enum(['fine', 'salary', 'heavy']).nullable().default(null), workModes: arr(3, z.enum(['onsite', 'hybrid', 'remote'])),
    locations: z.array(z.object({ label: s(120) })).max(10).default([]), maxCommuteMin: z.number().int().min(0).max(600).nullable().default(null),
    employmentTypes: arr(5, s(30)),
    // Only what the user states. Missing means unknown; Hyro never fills it in.
    workAuthorization: z.record(z.string().length(2), z.object({ entitled: z.boolean().nullable(), sponsorship: z.boolean().nullable() })).default({}),
    startAvailability: s(120).default(''), eeoPolicy: z.enum(['decline', 'ask']).default('decline'),
    toolExperience: z.record(z.string(), s(40)).default({}), languages: arr(12, s(60)), notes: s(4000).default(''),
  }),
  experiences: z.array(z.object({
    kind: z.enum(['employment', 'business', 'volunteer', 'internship', 'contract', 'freelance']).default('employment'),
    title: s(160).min(1), organization: s(160).min(1), location: s(120).default(''), dates: s(80).default(''), description: s(600).default(''),
    facts: arr(25, s(1000)),
  })).max(20).default([]),
  metrics: z.array(z.object({ value: s(40).min(1), label: s(120).min(1), context: s(400).default(''), experience: z.number().int().min(0).nullable().default(null) })).max(20).default([]),
  facts: arr(40, s(1000)), notOnRecord: arr(30, s(300)),
  education: z.array(z.object({ credential: s(200).min(1), institution: s(200).min(1), location: s(120).default(''), status: z.enum(['completed', 'in_progress', 'incomplete']).default('completed'), expected: s(40).default(''), detail: s(400).default('') })).max(8).default([]),
  skills: z.array(z.object({ category: s(60).default('General'), items: arr(40, s(120)) })).max(12).default([]),
  certifications: z.array(z.object({ name: s(200).min(1), issuer: s(200).default(''), dates: s(60).default(''), regulated: z.boolean().default(false) })).max(20).default([]),
  projects: z.array(z.object({ title: s(160).min(1), organization: s(160).default(''), dates: s(60).default(''), description: s(1200).default(''), bullets: arr(6, s(400)) })).max(10).default([]),
});
export type ProfileInput = z.infer<typeof ProfileInput>;

/** Replaces the user's fact bank and preferences with the reviewed input. Always scoped to userId. */
export async function writeProfile(userId: string, p: ProfileInput, source: string) {
  const a = supabaseAdmin();
  const must = async <T>(q: PromiseLike<{ error: { message: string } | null; data?: T | null }>) => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data as T; };
  const P = p.profile, R = p.prefs;
  await must(a.from('profiles').update({
    display_name: P.displayName || P.fullName.split(' ')[0] || null, full_name: P.fullName || null, headline: P.headline || null, contact: P.contact,
    country: P.country.toUpperCase(), region: P.region || null, city: P.city || null, currency: P.currency.toUpperCase(), timezone: P.timezone, locale: P.locale,
    career_stage: P.careerStage ?? null, industries: P.industries, experience_mode: P.experienceMode, voice_notes: P.voiceNotes || null, document_rules: P.documentRules,
    legacy_source: source,
  } as never).eq('user_id', userId));
  await must(a.from('career_preferences').update({
    role_families: R.roleFamilies, target_roles: R.targetRoles, excluded_roles: R.excludedRoles, industries: R.industries, excluded_employers: R.excludedEmployers,
    min_total_comp: R.minTotalComp, target_total_comp: R.targetTotalComp, min_base: R.minBase, comp_currency: R.compCurrency.toUpperCase(), comp_period: R.compPeriod,
    commission_preference: R.commissionPreference, work_modes: R.workModes, locations: R.locations, max_commute_min: R.maxCommuteMin, employment_types: R.employmentTypes,
    work_authorization: R.workAuthorization, start_availability: R.startAvailability || null, eeo_policy: R.eeoPolicy, tool_experience: R.toolExperience,
    languages: R.languages, notes: R.notes || null,
  } as never).eq('user_id', userId));

  for (const t of ['facts', 'experiences', 'education', 'skills', 'certifications', 'projects']) await must(a.from(t).delete().eq('user_id', userId));
  const exp = p.experiences.length ? await must<{ id: string }[]>(a.from('experiences').insert(p.experiences.map((x, i) => ({
    user_id: userId, kind: x.kind, title: x.title, organization: x.organization, location: x.location || null, display_dates: x.dates || null,
    description: x.description || null, sort_order: i, verified: true, source,
  })) as never).select('id')) : [];
  const facts: Record<string, unknown>[] = [];
  p.experiences.forEach((x, i) => x.facts.forEach((t, k) => facts.push({ user_id: userId, experience_id: exp[i]?.id ?? null, kind: 'fact', text: t, sort_order: k, verified: true, source })));
  p.metrics.forEach((m, k) => facts.push({ user_id: userId, experience_id: m.experience != null ? exp[m.experience]?.id ?? null : null, kind: 'metric', text: m.context || m.label, metric_value: m.value, metric_label: m.label, sort_order: k, verified: true, source }));
  p.facts.forEach((t, k) => facts.push({ user_id: userId, kind: 'fact', text: t, sort_order: 100 + k, verified: true, source }));
  p.notOnRecord.forEach((t, k) => facts.push({ user_id: userId, kind: 'not_on_record', text: t, sort_order: 200 + k, verified: true, source }));
  if (facts.length) await must(a.from('facts').insert(facts as never));
  if (p.education.length) await must(a.from('education').insert(p.education.map((e, i) => ({ user_id: userId, credential: e.credential, institution: e.institution, location: e.location || null, status: e.status, expected_date: e.expected || null, detail: e.detail || null, sort_order: i, verified: true })) as never));
  const skills = [...new Map(p.skills.flatMap((g) => g.items.filter(Boolean).map((n) => [`${g.category}|${n.toLowerCase()}`, { user_id: userId, category: g.category || 'General', name: n, verified: true }]))).values()];
  if (skills.length) await must(a.from('skills').insert(skills as never));
  if (p.certifications.length) await must(a.from('certifications').insert(p.certifications.map((c) => ({ user_id: userId, name: c.name, issuer: c.issuer || null, issued_on: c.dates || null, regulated: c.regulated, verified: false })) as never));
  if (p.projects.length) await must(a.from('projects').insert(p.projects.map((x, i) => ({ user_id: userId, title: x.title, organization: x.organization || null, dates: x.dates || null, description: [x.description, ...x.bullets].filter(Boolean).join(' ') || null, sort_order: i, verified: true })) as never));
}

// ───────────── Jobs / contacts / activity from a V1 export (the user's own backup) ─────────────
const V1Job = z.object({ id: z.string().max(80) }).passthrough();
export const V1Records = z.object({
  jobs: z.array(V1Job).max(500).default([]), contacts: z.array(z.object({ id: z.string().max(120), name: z.string().max(160) }).passthrough()).max(1000).default([]),
  activity: z.array(z.object({ text: z.string().max(500) }).passthrough()).max(2000).default([]),
  settings: z.record(z.string(), z.unknown()).optional(),
});

const https = (u: unknown) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u.slice(0, 2000) : '');
const d10 = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const STAGES = ['discovered', 'evaluated', 'preparing', 'review', 'ready', 'submitted', 'verify', 'screening', 'interviewing', 'final', 'offer', 'accepted', 'rejected', 'noreply', 'withdrawn', 'archived'];
const CSTAT = ['To send', 'Next batch', 'Request sent', 'Connected', 'Messaged', 'Replied', 'Referral asked', 'Referred', 'Not now', 'No reply'];

export async function importRecords(userId: string, r: z.infer<typeof V1Records>) {
  const a = supabaseAdmin(); const idMap = new Map<string, string>(); let jobs = 0, contacts = 0, events = 0, skipped = 0;
  for (const j of r.jobs as Record<string, any>[]) {
    if (j.demo) continue;
    const row = {
      user_id: userId, legacy_id: String(j.id), company: String(j.company ?? '').slice(0, 200), title: String(j.title ?? '').slice(0, 300), url: https(j.url), apply_url: https(j.applyUrl),
      source: j.source ?? null, location: j.location ?? null, work_mode: j.workMode ?? null, employment_type: j.employmentType ?? null, req_id: j.reqId ?? null,
      posted_at: d10(j.postedAt), closing_date: j.closingDate || null, discovered_at: j.discoveredAt || j.createdAt || new Date().toISOString(), pay: j.pay ?? {},
      meets_floor: ['yes', 'no', 'check'].includes(j.meetsFloor) ? j.meetsFloor : 'check', family: j.family ?? null,
      stage: STAGES.includes(j.stage) ? j.stage : 'discovered', fit10: Number.isInteger(j.fit10) && j.fit10 >= 1 && j.fit10 <= 10 ? j.fit10 : null,
      score_total: typeof j.score?.total === 'number' ? Math.round(j.score.total) : null, score: j.score ?? null, summary: j.summary ?? null, angle: j.angle ?? null, risk: j.risk ?? null,
      requirements: j.requirements ?? [], keywords: Array.isArray(j.keywords) ? j.keywords.slice(0, 30) : [], eligibility: j.eligibility ?? {}, research: j.research ?? {},
      jd_text: typeof j.jdText === 'string' ? j.jdText.slice(0, 29000) : null, content: j.content ?? null, answers: j.answers ?? [], outreach: j.outreach ?? {}, prep: j.prep ?? null,
      files: j.files ?? {}, warnings: j.warnings ?? [], next_step: j.nextStep ?? null, next_date: d10(j.nextDate), applied_at: d10(j.appliedAt), evidence: j.evidence ?? null,
      snoozed_until: d10(j.snoozedUntil), progress: j.progress ?? { done: [] }, verified: !!j.verified,
      notes: [j.notes, j.contactsText ? 'Contacts: ' + j.contactsText : '', Array.isArray(j.altUrls) && j.altUrls.length ? 'Other links: ' + j.altUrls.join(' ') : ''].filter(Boolean).join('\n').slice(0, 8000) || null,
      created_at: j.createdAt || new Date().toISOString(),
    };
    const { data, error } = await a.from('jobs').upsert(row as never, { onConflict: 'user_id,legacy_id' }).select('id').single();
    if (error) { if (error.code === '23505') { skipped++; continue; } throw new Error(`job ${j.company}: ${error.message}`); }
    const id = (data as { id: string }).id; idMap.set(String(j.id), id); jobs++;
    if (Array.isArray(j.timeline) && j.timeline.length) {
      await a.from('job_events').delete().eq('user_id', userId).eq('job_id', id).eq('kind', 'imported');
      const ev = j.timeline.slice(-80).filter((t: any) => t?.text).map((t: any) => ({ user_id: userId, job_id: id, kind: 'imported', text: String(t.text).slice(0, 500), at: t.at || new Date().toISOString() }));
      if (ev.length) { await a.from('job_events').insert(ev as never); events += ev.length; }
    }
    if (['submitted', 'verify', 'screening', 'interviewing', 'final', 'offer', 'accepted', 'rejected', 'noreply'].includes(row.stage) && (j.appliedAt || j.evidence)) {
      await a.from('applications').upsert({ user_id: userId, job_id: id, status: row.stage === 'verify' ? 'verify' : 'submitted', method: 'manual', evidence: j.evidence ?? { kind: 'imported' }, submitted_at: j.appliedAt || new Date().toISOString() } as never, { onConflict: 'job_id' });
    }
  }
  for (const c of r.contacts as Record<string, any>[]) {
    const row = {
      user_id: userId, legacy_id: String(c.id), name: String(c.name).slice(0, 160), company: String(c.company ?? ''), title: c.title ?? null, for_role: c.forRole ?? null,
      kind: ['manager', 'recruiter', 'peer', 'leader', 'alumni', 'other'].includes(c.kind) ? c.kind : 'other', status: CSTAT.includes(c.status) ? c.status : 'To send',
      why: c.why ?? null, note: typeof c.note === 'string' ? c.note.slice(0, 300) : null, linkedin: https(c.linkedin) || null, source: c.source ?? null, verified: !!c.verified,
      job_ids: (Array.isArray(c.jobIds) ? c.jobIds : []).map((x: string) => idMap.get(String(x))).filter(Boolean), sent_on: d10(c.sentOn), next_step: c.nextStep ?? null,
      next_date: d10(c.nextDate), notes: c.notes ?? null,
      ...(c.profile ? { profile: cleanProfile(c.profile) } : {}), ...(Array.isArray(c.mutuals) ? { mutuals: cleanMutuals(c.mutuals) } : {}),
    };
    const { error } = await a.from('contacts').upsert(row as never, { onConflict: 'user_id,legacy_id' });
    if (error && /linkedin/.test(error.message)) { row.linkedin = null; await a.from('contacts').upsert(row as never, { onConflict: 'user_id,legacy_id' }); }
    else if (error) throw new Error(`contact: ${error.message}`);
    contacts++;
  }
  const acts = (r.activity as Record<string, any>[]).slice(-300).map((x) => ({ user_id: userId, at: x.at || new Date().toISOString(), kind: ['you', 'hyro', 'system'].includes(x.kind) ? x.kind : 'system', text: String(x.text).slice(0, 500), job_id: x.jobId ? idMap.get(String(x.jobId)) ?? null : null }));
  if (acts.length) await a.from('activity_events').insert(acts as never);
  const st = r.settings as Record<string, any> | undefined;
  if (st) {
    if (d10(st.missionStart)) await a.from('profiles').update({ mission_start: d10(st.missionStart) } as never).eq('user_id', userId);
    const patch: Record<string, unknown> = {};
    if (Number.isFinite(+st.dailyLimit)) patch.daily_prepare_limit = Math.max(0, Math.min(25, +st.dailyLimit));
    if (Number.isFinite(+st.threshold)) patch.prepare_threshold = Math.max(50, Math.min(100, +st.threshold));
    if (Object.keys(patch).length) await a.from('user_settings').update(patch as never).eq('user_id', userId);
  }
  return { jobs, contacts, events, activity: acts.length, skipped };
}
