import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadBundle, floorOf, targetOf, type Bundle } from '@/lib/profile';
import { claudeJson, type Block } from '@/lib/ai/gateway';
import * as P from '@/lib/ai/prompts';
import { fetchPosting } from '@/lib/postings';
import { computeScore, factGuard, shortTitle } from '@/lib/scoring';
import { env } from '@/lib/env';

type Job = Record<string, any>;
const STEPS = ['extract', 'evaluate', 'keywords', 'research', 'resume', 'letter', 'answers', 'outreach', 'queue', 'track'] as const;
class StepError extends Error { constructor(public step: string, msg: string) { super(msg); } }

const FX: Record<string, number> = { CAD: 1, USD: 1.37, EUR: 1.48, GBP: 1.74, AUD: 0.9, INR: 0.016, PKR: 0.0049 };
const fxTo = (home: string) => (cur: string) => (FX[cur] && FX[home] ? FX[cur] / FX[home] : 1);

async function getJob(userId: string, id: string) {
  const { data } = await supabaseAdmin().from('jobs').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!data) throw new Error('Job not found');
  return data as Job;
}
async function patchJob(userId: string, id: string, patch: Record<string, unknown>, note?: string) {
  const a = supabaseAdmin();
  const { error } = await a.from('jobs').update(patch as never).eq('id', id).eq('user_id', userId);
  if (error) throw new Error('save failed: ' + error.message);
  if (note) await a.from('job_events').insert({ user_id: userId, job_id: id, kind: 'hyro', text: note } as never);
}

export function candidateBlock(b: Bundle) {
  const contact = (b.profile.contact ?? []) as { text: string; link?: string }[];
  const name = b.profile.full_name || b.profile.display_name || 'Candidate';
  return { name, signature: name, fileName: name, contact };
}

export function assemble(b: Bundle, job: Job, w: Record<string, any>) {
  const metrics = b.facts.filter((f) => f.kind === 'metric');
  const st = (i: number) => (metrics[i] ? [metrics[i].metric_value, metrics[i].metric_label] : null);
  const roles = b.experiences.map((x, i) => ({
    title: x.title, org: x.organization, dates: x.display_dates || [x.start_date, x.end_date].filter(Boolean).join(' – '), desc: x.description || '',
    bullets: ((w.bullets ?? {})[i] ?? (w.bullets ?? {})[String(i)] ?? []).filter((s: unknown) => typeof s === 'string' && s.trim()).slice(0, 6),
  })).filter((r) => r.bullets.length);
  const projects = b.projects.map((p, i) => ({ title: p.title, org: p.organization || '', dates: p.dates || '', bullets: ((w.projectBullets ?? {})[i] ?? (w.projectBullets ?? {})[String(i)] ?? []).filter(Boolean).slice(0, 4) })).filter((p) => p.bullets.length);
  const ed = b.education[0];
  const city = String(job.location ?? '').split(/[,·]/)[0].trim();
  return {
    label: `${job.company} ${shortTitle(job.title)}`,
    candidate: candidateBlock(b),
    resume: {
      headline: w.headline ?? '', stats: (w.stats ?? []).map(st).filter(Boolean).slice(0, 4), summary: w.summary ?? '', roles, projects,
      education: ed ? { degree: ed.credential, school: ed.institution, location: ed.location ?? '', detail: ed.detail ?? '' } : null,
      skills: (w.skills ?? []).filter((x: unknown) => Array.isArray(x) && x.length === 2),
    },
    letter: {
      date: new Date().toLocaleDateString(b.profile.locale || 'en-CA', { month: 'long', day: 'numeric', year: 'numeric' }),
      recipient: [job.company, ...((job.research?.address ?? []) as string[]).filter(Boolean).slice(0, 2)],
      re: w.letter?.re || `${job.title}${city ? ', ' + city : ''}`, greeting: w.letter?.greeting || `Dear ${job.company} team,`,
      hook: Array.isArray(w.letter?.hook) ? w.letter.hook.slice(0, 2) : null,
      stats: (w.letter?.stats ?? []).map(st).filter(Boolean).slice(0, 3), paragraphs: (w.letter?.paragraphs ?? []).filter(Boolean), closing: 'Sincerely,',
    },
  };
}

function contentText(c: ReturnType<typeof assemble>) {
  return [c.resume.headline, c.resume.summary, ...c.resume.roles.flatMap((r) => r.bullets), ...c.resume.projects.flatMap((r) => r.bullets), ...(c.letter.hook ?? []), ...c.letter.paragraphs].join(' \n ');
}

/**
 * Runs (or resumes) the full application workflow for one job on the server.
 * Each step saves as it finishes, so a crash, timeout or closed phone loses nothing.
 */
export async function runPipeline(userId: string, jobId: string, opts: { full: boolean; images?: Block[] }) {
  const a = supabaseAdmin();
  let job = await getJob(userId, jobId);
  const done = new Set<string>(job.progress?.done ?? []);
  const mark = async (k: string, patch: Record<string, unknown> = {}, note?: string) => {
    done.add(k);
    await patchJob(userId, jobId, { ...patch, progress: { done: [...done], at: new Date().toISOString(), running: null } }, note);
    job = await getJob(userId, jobId);
  };
  const running = (k: string) => patchJob(userId, jobId, { progress: { done: [...done], running: k, at: new Date().toISOString() } });
  const b = await loadBundle(userId);
  const home = String(b.prefs.comp_currency || b.profile.currency || 'CAD');

  try {
    if (!done.has('extract')) {
      await running('extract');
      let text = String(job.jd_text ?? ''); const patch: Record<string, unknown> = {};
      if (opts.images?.length) {
        const f = await claudeJson<Record<string, any>>({ userId, purpose: 'image', system: P.SYSTEM_RECRUITER, model: env.modelDefault(), messages: [{ role: 'user', content: [...opts.images, { type: 'text', text: P.imagePrompt() }] }] });
        if (f.description) text = f.description + (text ? '\n\n' + text : '');
      } else if (job.url && text.length < 400) {
        const post = await fetchPosting(job.url);
        if (post.found && post.open === false) {
          await mark('extract', { stage: 'archived', notes: (job.notes ? job.notes + '\n' : '') + 'The original posting is closed or removed.' }, 'Original posting is closed; archived');
          return { closed: true };
        }
        if (post.found && post.description) {
          text = post.description; Object.assign(patch, { platform: post.platform, verified: true, company: post.company || job.company, title: post.title || job.title, location: post.location || job.location, apply_url: post.applyUrl?.startsWith('https://') ? post.applyUrl : job.apply_url, posted_at: post.postedAt || job.posted_at, research: { ...(job.research ?? {}), questions: post.questions ?? [] } });
          if (post.payText) patch.pay = { ...(job.pay ?? {}), text: post.payText };
        } else {
          const f = await claudeJson<Record<string, any>>({ userId, purpose: 'find_posting', system: P.SYSTEM_RECRUITER, model: env.modelDefault(), webSearch: true, messages: [{ role: 'user', content: P.findPostingPrompt(job.url, text) }] });
          if (f.found && f.description) { text = (text ? text + '\n\n' : '') + f.description; Object.assign(patch, { verified: true, platform: post.platform }); if (typeof f.applyUrl === 'string' && f.applyUrl.startsWith('https://')) patch.apply_url = f.applyUrl; }
        }
      }
      if (text.length < 120) throw new StepError('extract', "Hyro couldn't read this posting (the site blocks readers). Paste the job description text and press Continue.");
      await mark('extract', { ...patch, jd_text: text.slice(0, 29000) }, patch.verified ? 'Read the original posting' : 'Read the posting');
    }

    if (!done.has('evaluate')) {
      await running('evaluate');
      const an = await claudeJson<Record<string, any>>({ userId, purpose: 'evaluate', system: P.SYSTEM_RECRUITER, messages: [{ role: 'user', content: P.analyzePrompt(b, { url: job.url, jdText: job.jd_text }) }], maxTokens: 4000 });
      const sc = computeScore({ ...an, postedDate: an.postedDate || job.posted_at || '' }, floorOf(b), targetOf(b), fxTo(home));
      const ko = (an.knockouts ?? []).filter((k: any) => k?.text);
      for (const r of an.regulated ?? []) if (r?.requirement && !r.candidateHasVerified) ko.push({ text: `Requires ${r.requirement} (not verified on your profile)`, severity: 'blocker' });
      await mark('evaluate', {
        company: an.company || job.company, title: an.title || job.title, location: an.location || job.location, work_mode: an.workMode || job.work_mode,
        employment_type: an.employmentType || job.employment_type, req_id: an.reqId || job.req_id,
        apply_url: job.apply_url || (String(an.applyUrl ?? '').startsWith('https://') ? an.applyUrl : ''),
        posted_at: /^\d{4}-\d{2}-\d{2}$/.test(an.postedDate ?? '') ? an.postedDate : job.posted_at, closing_date: an.closingDate || null,
        pay: { ...(job.pay ?? {}), text: an.payText || job.pay?.text || '', baseMin: an.baseMin ?? null, baseMax: an.baseMax ?? null, ote: an.ote ?? null, currency: an.currency || home },
        summary: an.summary ?? '', family: an.family ?? null, requirements: (an.requirements ?? []).slice(0, 24),
        eligibility: { status: ko.some((k: any) => k.severity === 'blocker') ? 'blocked' : ko.length ? 'check' : 'ok', knockouts: ko },
        angle: an.angle ?? '', risk: an.risk ?? '', score: sc.score, score_total: sc.score.total, meets_floor: sc.meetsFloor, keywords: (an.keywords ?? []).slice(0, 16),
      }, `Scored ${sc.score.total}/100`);
      await mark('keywords');
    }

    if (!opts.full) { if (['discovered'].includes(job.stage)) await patchJob(userId, jobId, { stage: 'evaluated' }); return { evaluated: true }; }

    if (!job.gate_override && (job.eligibility?.status === 'blocked' || job.meets_floor === 'no')) {
      await patchJob(userId, jobId, { gate_override: true });
      const why = job.eligibility?.status === 'blocked' ? `a requirement may rule you out (${job.eligibility.knockouts?.find((k: any) => k.severity === 'blocker')?.text ?? 'see Overview'})` : 'the posted pay looks below your floor';
      throw new StepError('research', `Paused before writing anything: ${why}. Press Continue to build it anyway, or archive it.`);
    }
    if (['discovered', 'evaluated'].includes(job.stage)) await patchJob(userId, jobId, { stage: 'preparing' }, 'Started preparing the package');

    if (!done.has('research')) {
      await running('research');
      const r = await claudeJson<Record<string, any>>({ userId, purpose: 'research', system: P.SYSTEM_RECRUITER, model: env.modelDefault(), webSearch: true, messages: [{ role: 'user', content: P.researchPrompt(job as any) }] });
      let n = 0;
      for (const p of (r.people ?? []).slice(0, 6)) {
        if (!p?.name) continue;
        const url = [p.profileUrl, p.sourceUrl].find((u: unknown) => typeof u === 'string' && u.startsWith('https://')) ?? '';
        // Two plain equality lookups (no string-built filters from AI output).
        let ex: unknown = null;
        if (url) ex = (await a.from('contacts').select('id,job_ids').eq('user_id', userId).eq('linkedin', url).maybeSingle()).data;
        if (!ex) ex = (await a.from('contacts').select('id,job_ids').eq('user_id', userId).eq('name', String(p.name)).eq('company', String(job.company)).maybeSingle()).data;
        if (ex) { const ids = new Set([...((ex as any).job_ids ?? []), jobId]); await a.from('contacts').update({ job_ids: [...ids] } as never).eq('id', (ex as any).id).eq('user_id', userId); continue; }
        const kind = ['manager', 'recruiter', 'peer', 'leader'].includes(p.kind) ? p.kind : 'peer';
        await a.from('contacts').insert({ user_id: userId, name: String(p.name).slice(0, 160), company: job.company, title: p.title ?? '', for_role: shortTitle(job.title), kind, why: p.why ?? '', linkedin: url || null, source: typeof p.sourceUrl === 'string' && p.sourceUrl.startsWith('https://') ? p.sourceUrl : '', verified: false, status: n < 3 ? 'To send' : 'Next batch', job_ids: [jobId] } as never);
        n++;
      }
      await mark('research', { research: { ...(job.research ?? {}), facts: (r.facts ?? []).slice(0, 4), address: r.address ?? [], whatTheySell: r.whatTheySell ?? '', notes: r.notes ?? '' } }, n ? `Found ${n} people at ${job.company} on public pages` : `Researched ${job.company}; no verifiable contacts found yet`);
    }

    if (!done.has('resume')) {
      await running('resume');
      const w = await claudeJson<Record<string, any>>({ userId, purpose: 'write', system: P.writerSystem(b), messages: [{ role: 'user', content: P.writePrompt(b, job) }], maxTokens: 9000, timeoutMs: 200_000 });
      const content = assemble(b, job, w);
      const sources = [JSON.stringify(b.facts), JSON.stringify(b.experiences), JSON.stringify(b.education), job.jd_text ?? '', JSON.stringify(job.research ?? {})].join(' ');
      await mark('resume', { content, answers: (w.answers ?? []).filter((x: any) => x?.q), outreach: w.outreach ?? {}, warnings: factGuard(contentText(content), sources, w.unverified ?? []) }, 'Tailored the resume');
      await mark('letter', {}, 'Wrote the cover letter');
      await mark('answers', {}, 'Prepared screening answers');
      const o = w.outreach ?? {};
      const { data: cs } = await a.from('contacts').select('id,kind,note').eq('user_id', userId).contains('job_ids', [jobId]);
      for (const c of (cs as any[]) ?? []) {
        const note = c.kind === 'manager' ? o.manager : c.kind === 'recruiter' ? o.recruiter : '';
        if (note && !c.note) await a.from('contacts').update({ note: String(note).slice(0, 200) } as never).eq('id', c.id).eq('user_id', userId);
      }
      await mark('outreach', {}, 'Wrote outreach messages');
    }

    if (!done.has('queue')) {
      await mark('queue', { stage: 'review', next_step: 'Review the package, then approve it', next_date: new Date().toISOString().slice(0, 10) }, 'Package ready for your review');
      await a.from('activity_events').insert({ user_id: userId, kind: 'hyro', text: `Prepared ${job.company} · ${job.title} (score ${job.score_total ?? '–'})`, job_id: jobId } as never);
    }
    if (!done.has('track')) await mark('track');
    return { ok: true };
  } catch (e) {
    const step = e instanceof StepError ? e.step : STEPS.find((s) => !done.has(s)) ?? '';
    const msg = e instanceof StepError ? e.message : (e as { status?: number }).status === 402 ? (e as Error).message : 'A step failed. Your progress is saved; press Continue to retry.';
    await patchJob(userId, jobId, { progress: { done: [...done], error: msg, failed: step, running: null, at: new Date().toISOString() } });
    if (!(e instanceof StepError)) throw e;
    return { paused: true };
  }
}
