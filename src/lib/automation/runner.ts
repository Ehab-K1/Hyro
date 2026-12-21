import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadBundle, type Bundle } from '@/lib/profile';
import { REGISTRY, canAutoFill } from '@/lib/automation/registry';
import { fillInSandbox, type FillResult } from '@/lib/automation/sandbox';
import { docxBuffer, docxName, type Content } from '@/lib/docs/docx';
import { detectPlatform } from '@/lib/postings';

const SENSITIVE = /(gender|race|ethnic|veteran|disabilit|sexual orientation|pronoun|criminal|convicted|security clearance|date of birth|social insurance|ssn|sin number|bank|credit card)/i;

/** Answers Hyro may type for this user: only what they stated or approved. Sensitive topics are never inferred. */
export function answerBook(b: Bundle, job: Record<string, any>, country = 'CA') {
  const out: Record<string, string | boolean> = {};
  const contact = (b.profile.contact ?? []) as { text: string; link?: string }[];
  const link = contact.find((c) => /linkedin\.com/i.test(c.link || c.text));
  if (link) out['LinkedIn Profile'] = link.link || `https://${link.text.replace(/^https?:\/\//, '')}`;
  const wa = (b.prefs.work_authorization ?? {})[country];
  const cname = ({ CA: 'Canada', US: 'the United States', GB: 'the United Kingdom' } as Record<string, string>)[country] ?? country;
  if (wa && typeof wa.entitled === 'boolean') { out[`legally authorized to work in ${cname}`] = wa.entitled ? 'Yes' : 'No'; out[`legally entitled to work in ${cname}`] = wa.entitled ? 'Yes' : 'No'; }
  if (wa && typeof wa.sponsorship === 'boolean') { out['require sponsorship'] = wa.sponsorship ? 'Yes' : 'No'; out['visa sponsorship'] = wa.sponsorship ? 'Yes' : 'No'; }
  for (const a of b.answers) if (a.question && a.answer && !SENSITIVE.test(a.question)) out[a.question] = a.answer;
  for (const a of (job.answers ?? []) as { q: string; a: string }[]) if (a?.q && a.a && !/\[confirm/i.test(a.a) && !SENSITIVE.test(a.q) && !/salary/i.test(a.q)) out[a.q] = a.a;
  return out;
}

async function approval(userId: string, jobId: string, kind: string, f: Record<string, unknown>) {
  const a = supabaseAdmin();
  await a.from('approvals').update({ status: 'cancelled', resolved_at: new Date().toISOString() } as never).eq('user_id', userId).eq('job_id', jobId).eq('kind', kind).eq('status', 'pending');
  await a.from('approvals').insert({ user_id: userId, job_id: jobId, kind, ...f } as never);
}

async function keepEvidence(userId: string, jobId: string, r: FillResult, label: string) {
  if (!r.screenshot) return null;
  const path = `${userId}/${jobId}/${Date.now()}-${label}.jpg`;
  const up = await supabaseAdmin().storage.from('evidence').upload(path, Buffer.from(r.screenshot, 'base64'), { contentType: 'image/jpeg' });
  return up.error ? null : path;
}

/**
 * Fills (and, only with an approval, submits) one application in an isolated sandbox.
 * Every outcome that needs the person becomes one clear approval in the Action Center.
 */
export async function runApplication(userId: string, jobId: string, o: { submit: boolean; approvalId?: string }) {
  const a = supabaseAdmin(); const b = await loadBundle(userId);
  const { data: jr } = await a.from('jobs').select('*').eq('id', jobId).eq('user_id', userId).maybeSingle();
  const job = jr as Record<string, any> | null;
  if (!job) throw new Error('Job not found');
  if (b.settings.paused) return { summary: 'Paused' };
  const target = job.apply_url || job.url;
  const platform = job.platform || detectPlatform(target).platform;
  const cap = REGISTRY[platform] ?? REGISTRY.other;
  if (!canAutoFill(platform) || !target) {
    await approval(userId, jobId, 'submit_application', {
      title: `Submit ${job.company} yourself`, what_happened: `${cap.name} forms aren't filled automatically yet.`, why_needed: cap.notes,
      recommended: 'Open the form, paste the prepared answers, upload the resume and cover letter, then tell Hyro you submitted it.', after: 'Hyro records the evidence and sets a follow-up.',
      est_seconds: 300, payload: { mode: 'manual', url: target },
    });
    return { summary: 'Needs you: manual submission', waitingUser: true };
  }
  if (o.submit) {
    const { data: ap } = await a.from('approvals').select('*').eq('id', o.approvalId ?? '').eq('user_id', userId).maybeSingle();
    if (!ap || (ap as any).status !== 'approved' || (ap as any).kind !== 'submit_application') throw Object.assign(new Error('Submission needs your approval'), { status: 403 });
    const { data: dup } = await a.from('applications').select('id').eq('job_id', jobId).maybeSingle();
    if (dup) return { summary: 'Already submitted; not sending twice' };
  }
  const c = job.content as Content | null;
  if (!c) throw new Error('Prepare the package first');
  const [first, ...rest] = String(b.profile.full_name || c.candidate.name || '').split(' ');
  const email = ((b.profile.contact ?? []) as { text: string; link?: string }[]).find((x) => /@/.test(x.text))?.text ?? '';
  const phone = ((b.profile.contact ?? []) as { text: string }[]).find((x) => /^[+\d][\d\s().-]{6,}$/.test(x.text))?.text ?? '';
  const host = new URL(target).hostname;
  const allowed = [...new Set([...cap.allowedHosts, host])];

  const result = await fillInSandbox({
    url: target, allowedHosts: allowed, submit: o.submit, firstName: first ?? '', lastName: rest.join(' '), email, phone,
    location: [b.profile.city, b.profile.region].filter(Boolean).join(', '), answers: answerBook(b, job, b.profile.country || 'CA'),
    files: { resume: { name: docxName(c, 'resume'), data: await docxBuffer(c, 'resume') }, letter: { name: docxName(c, 'letter'), data: await docxBuffer(c, 'letter') } },
  });
  const shot = await keepEvidence(userId, jobId, result, o.submit ? 'after-submit' : 'filled');
  await a.from('job_events').insert({ user_id: userId, job_id: jobId, kind: 'hyro', text: o.submit ? 'Hyro pressed Submit in a sealed browser' : `Hyro filled ${result.filled.length} fields in a sealed browser` } as never);

  if (result.error === 'HUMAN_CHECK' || result.captcha) {
    await approval(userId, jobId, 'human_check', {
      title: `${job.company} asks for a human check`, what_happened: 'The form shows a CAPTCHA or similar check. Hyro never solves or bypasses these.',
      why_needed: 'Only you can complete it.', recommended: 'Open the form and submit it yourself; everything you need is in the package.', after: 'Tell Hyro you submitted it to record the evidence.',
      est_seconds: 240, payload: { url: target, screenshot: shot },
    });
    return { summary: 'Needs you: human check', waitingUser: true };
  }
  if (!result.ok) throw new Error('The form could not be filled: ' + result.error.slice(0, 120));
  if (result.missing.length) {
    await approval(userId, jobId, 'missing_answer', {
      title: `${result.missing.length} question${result.missing.length > 1 ? 's' : ''} only you can answer`, what_happened: `The ${job.company} form asks things Hyro has no confirmed answer for.`,
      why_needed: 'Hyro never guesses answers about authorization, identity, demographics, legal declarations or pay commitments.',
      recommended: 'Answer them once; reusable answers are saved for future forms.', after: 'Hyro fills the form again and asks before submitting.',
      est_seconds: 30 * result.missing.length, payload: { questions: result.missing, url: target },
    });
    return { summary: 'Needs you: answers', waitingUser: true };
  }
  if (!o.submit) {
    await approval(userId, jobId, 'submit_application', {
      title: `Submit to ${job.company}?`, what_happened: `Hyro filled ${result.filled.length} fields and attached your tailored resume and cover letter.`,
      why_needed: 'Nothing is submitted without your yes.', recommended: 'Check the screenshot, then approve.', after: 'Hyro submits once, captures the confirmation and sets a follow-up.',
      est_seconds: 20, payload: { url: target, screenshot: shot, filled: result.filled.slice(0, 40) },
    });
    return { summary: 'Filled; waiting for your approval', waitingUser: true };
  }
  const evidence = result.submitted
    ? { kind: 'hyro', note: result.confirmation.slice(0, 300), finalUrl: result.finalUrl, screenshot: shot, at: new Date().toISOString() }
    : { kind: 'unsure', note: 'No confirmation message was detected after Submit.', finalUrl: result.finalUrl, screenshot: shot, at: new Date().toISOString() };
  // Ownership was checked above (job selected by id AND user_id).
  await a.rpc('record_submission' as never, { p_job: jobId, p_evidence: evidence, p_method: b.settings.mode === 'autopilot' ? 'autopilot' : 'assisted' } as never);
  await a.from('approvals').update({ status: 'done', resolved_at: new Date().toISOString() } as never).eq('id', o.approvalId!).eq('user_id', userId);
  return { summary: result.submitted ? 'Submitted and confirmed' : 'Submitted; confirmation not detected (marked Verification required)' };
}
