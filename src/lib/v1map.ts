// Translates between database rows and the document shapes the (preserved) V1 interface reads.
// Writes from the browser go through explicit allowlists; server-owned fields can't be set by the client.

type Row = Record<string, any>;
const iso = (v: unknown) => (v == null ? undefined : String(v));

export function jobToV1(r: Row, events: Row[] = []) {
  return {
    id: r.id, company: r.company, title: r.title, url: r.url || '', applyUrl: r.apply_url || '', platform: r.platform ?? '',
    source: r.source ?? '', location: r.location ?? '', workMode: r.work_mode ?? '', employmentType: r.employment_type ?? '', reqId: r.req_id ?? '',
    postedAt: r.posted_at ?? '', closingDate: r.closing_date ?? '', discoveredAt: iso(r.discovered_at), pay: r.pay ?? {}, meetsFloor: r.meets_floor,
    family: r.family ?? '', stage: r.stage, fit10: r.fit10 ?? null, score: r.score ?? (r.score_total != null ? { total: r.score_total } : null),
    summary: r.summary ?? '', angle: r.angle ?? '', risk: r.risk ?? '', requirements: r.requirements ?? [], keywords: r.keywords ?? [],
    eligibility: r.eligibility ?? {}, research: r.research ?? {}, jdText: r.jd_text ?? '', content: r.content ?? null, answers: r.answers ?? [],
    outreach: r.outreach ?? {}, prep: r.prep ?? null, files: r.files ?? {}, warnings: r.warnings ?? [], nextStep: r.next_step ?? '',
    nextDate: r.next_date ?? '', appliedAt: r.applied_at ?? '', evidence: r.evidence ?? null, snoozedUntil: r.snoozed_until ?? '',
    progress: r.progress ?? { done: [] }, gateOverride: !!r.gate_override, verified: !!r.verified, notes: r.notes ?? '', demo: !!r.demo,
    createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    timeline: events.map((e) => ({ at: e.at, text: e.text })),
  };
}

export function contactToV1(r: Row) {
  return {
    id: r.id, name: r.name, company: r.company, title: r.title ?? '', forRole: r.for_role ?? '', kind: r.kind, status: r.status, why: r.why ?? '',
    note: r.note ?? '', linkedin: r.linkedin ?? '', source: r.source ?? '', verified: !!r.verified, jobIds: r.job_ids ?? [], sentOn: r.sent_on ?? '',
    nextStep: r.next_step ?? '', nextDate: r.next_date ?? '', notes: r.notes ?? '', createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  };
}

const STAGES = new Set(['discovered', 'evaluated', 'preparing', 'review', 'ready', 'screening', 'interviewing', 'final', 'offer', 'accepted', 'rejected', 'noreply', 'withdrawn', 'archived']);
const date = (v: unknown) => (v === '' || v == null ? null : /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : undefined);
const text = (n: number) => (v: unknown) => (v == null ? null : typeof v === 'string' ? v.slice(0, n) : undefined);
const https = (v: unknown) => (v === '' || v == null ? '' : typeof v === 'string' && /^https:\/\//i.test(v) ? v.slice(0, 2000) : undefined);

/** Fields the browser may change on a job. 'submitted' and 'verify' are only reachable with evidence (record_submission). */
const JOB_FIELDS: Record<string, [string, (v: unknown) => unknown]> = {
  stage: ['stage', (v) => (typeof v === 'string' && STAGES.has(v) ? v : undefined)],
  notes: ['notes', text(8000)], nextStep: ['next_step', text(300)], nextDate: ['next_date', date], snoozedUntil: ['snoozed_until', date],
  gateOverride: ['gate_override', (v) => (typeof v === 'boolean' ? v : undefined)],
  company: ['company', text(200)], title: ['title', text(300)], location: ['location', text(200)], workMode: ['work_mode', text(40)],
  url: ['url', https], applyUrl: ['apply_url', https],
};
const CONTACT_FIELDS: Record<string, [string, (v: unknown) => unknown]> = {
  status: ['status', (v) => (typeof v === 'string' ? v : undefined)], sentOn: ['sent_on', date], nextStep: ['next_step', text(300)],
  nextDate: ['next_date', date], note: ['note', text(300)], notes: ['notes', text(4000)], name: ['name', text(160)], title: ['title', text(200)],
  linkedin: ['linkedin', https],
};

function pick(src: Row, map: Record<string, [string, (v: unknown) => unknown]>) {
  const out: Row = {}; const rejected: string[] = [];
  for (const [k, v] of Object.entries(src)) {
    const m = map[k]; if (!m) continue;
    const val = m[1](v); if (val === undefined) { rejected.push(k); continue; }
    out[m[0]] = val;
  }
  return { out, rejected };
}

export function jobPatchFromV1(p: Row) {
  const r = pick(p, JOB_FIELDS);
  if (p.progress && typeof p.progress === 'object') r.out.progress_clear_error = true; // only clearing an error is allowed
  return r;
}
export const contactPatchFromV1 = (p: Row) => pick(p, CONTACT_FIELDS);

export function settingsPatchFromV1(p: Row) {
  const out: Row = {}; const profile: Row = {};
  if (p.mode === 'manual' || p.mode === 'assisted') out.mode = p.mode;
  if (typeof p.paused === 'boolean') out.paused = p.paused;
  if (Number.isFinite(+p.dailyLimit)) out.daily_prepare_limit = Math.max(0, Math.min(25, Math.round(+p.dailyLimit)));
  if (Number.isFinite(+p.threshold)) out.prepare_threshold = Math.max(50, Math.min(100, Math.round(+p.threshold)));
  if (date(p.missionStart)) profile.mission_start = p.missionStart;
  return { settings: out, profile };
}
