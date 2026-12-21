import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('no db in unit tests'); } }));
import { computeScore, factGuard, shortTitle } from '@/lib/scoring';
import { detectPlatform, isPrivateIp, htmlToText } from '@/lib/postings';
import { jobPatchFromV1, contactPatchFromV1, settingsPatchFromV1, jobToV1 } from '@/lib/v1map';
import { sniff, zipInfo } from '@/lib/documents';
import { ProfileInput } from '@/lib/importer';
import { answerBook } from '@/lib/automation/runner';
import { parseResult } from '@/lib/automation/sandbox';
import { canAutoFill, REGISTRY } from '@/lib/automation/registry';
import { buildDocument, docxBuffer } from '@/lib/docs/docx';

const today = new Date('2026-12-21T15:00:00Z');

describe('scoring', () => {
  it('treats unknown pay and date as unknown, not good news', () => {
    const r = computeScore({ fit: { skills: 1, experience: 1, direction: 1, education: 1, location: 1, referral: 1 } }, 60000, null, () => 1, today);
    expect(r.score.parts.comp).toBe(7.5); expect(r.score.parts.fresh).toBe(4); expect(r.meetsFloor).toBe('check');
  });
  it('flags pay under the floor and converts currency', () => {
    expect(computeScore({ ote: 50000, currency: 'CAD' }, 60000, null, () => 1, today).meetsFloor).toBe('no');
    expect(computeScore({ ote: 50000, currency: 'USD' }, 60000, null, (c) => (c === 'USD' ? 1.37 : 1), today).meetsFloor).toBe('yes');
  });
  it('rewards fresh postings', () => {
    expect(computeScore({ postedDate: '2026-12-21' }, null, null, () => 1, today).score.parts.fresh).toBe(10);
    expect(computeScore({ postedDate: '2026-11-01' }, null, null, () => 1, today).score.parts.fresh).toBe(1);
  });
  it('total is bounded 0..100', () => {
    const r = computeScore({ ote: 200000, postedDate: '2026-12-21', fit: { skills: 9, experience: 9, direction: 9, education: 9, location: 9, referral: 9 } }, 60000, 80000, () => 1, today);
    expect(r.score.total).toBe(100);
  });
});

describe('fact guard', () => {
  it('flags numbers not in the sources and clichés', () => {
    const w = factGuard('I closed 42 deals and grew revenue 400%. I am passionate.', 'closed 42 deals against a quota of 35');
    expect(w).toContain('Unverified number: 400%'); expect(w.some((x) => x.includes('passionate'))).toBe(true);
    expect(w.some((x) => x.includes(' 55'))).toBe(false);
  });
  it('ignores years and trailing punctuation', () => {
    expect(factGuard('Since 2024, I closed 12.', 'closed 12 deals')).toEqual([]);
  });
  it('short titles', () => { expect(shortTitle('Sales Development Representative (Remote)')).toBe('SDR'); });
});

describe('postings', () => {
  it('detects platforms', () => {
    expect(detectPlatform('https://job-boards.greenhouse.io/acme/jobs/123').platform).toBe('greenhouse');
    expect(detectPlatform('https://jobs.lever.co/acme/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d').platform).toBe('lever');
    expect(detectPlatform('https://jobs.ashbyhq.com/acme/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d').platform).toBe('ashby');
    expect(detectPlatform('https://acme.wd3.myworkdayjobs.com/en-US/Careers/job/Toronto/X_R1').platform).toBe('workday');
    expect(detectPlatform('https://www.linkedin.com/jobs/view/1').platform).toBe('linkedin');
  });
  it('blocks private and metadata addresses (SSRF)', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.16.5.5', '169.254.169.254', '::1', 'fd00::1', '0.0.0.0', '100.64.1.1']) expect(isPrivateIp(ip)).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });
  it('turns html into text without scripts', () => {
    expect(htmlToText('<p>Hi</p><script>alert(1)</script><style>x{}</style><li>One</li>')).not.toMatch(/alert|x\{/);
  });
});

describe('browser write allowlists', () => {
  it('jobs: keeps user fields, drops server-owned ones', () => {
    const { out, rejected } = jobPatchFromV1({ stage: 'ready', notes: 'n', content: { x: 1 }, score: { total: 99 }, user_id: 'x', url: 'http://insecure', nextDate: '2026-12-22' });
    expect(out).toEqual({ stage: 'ready', notes: 'n', next_date: '2026-12-22' });
    expect(rejected).toContain('url');
  });
  it('jobs: stage submitted is not settable here', () => { expect(jobPatchFromV1({ stage: 'submitted' }).out.stage).toBeUndefined(); });
  it('contacts and settings', () => {
    expect(contactPatchFromV1({ status: 'Request sent', job_ids: ['x'] }).out).toEqual({ status: 'Request sent' });
    const s = settingsPatchFromV1({ mode: 'autopilot', paused: true, dailyLimit: 99, threshold: 10 });
    expect(s.settings).toEqual({ paused: true, daily_prepare_limit: 25, prepare_threshold: 50 });
  });
  it('maps rows to the interface shape', () => {
    const j = jobToV1({ id: 'a', company: 'C', title: 'T', stage: 'review', score_total: 81, apply_url: 'https://x', progress: { done: ['extract'] } }, [{ at: 't', text: 'Added' }]);
    expect(j.score).toEqual({ total: 81 }); expect(j.applyUrl).toBe('https://x'); expect(j.timeline).toHaveLength(1);
  });
});

describe('documents', () => {
  it('sniffs by bytes, not names', () => {
    expect(sniff(Buffer.from('%PDF-1.7\n'))).toBe('application/pdf');
    expect(sniff(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('image/png');
    expect(sniff(Buffer.from('<html><script>'))).toBeNull();
    expect(sniff(Buffer.from('MZ\x90\x00'))).toBeNull();
  });
  it('recognises a real .docx and reads its zip directory', async () => {
    const c = { label: 'Acme SDR', candidate: { name: 'Test Person', signature: 'Test Person', fileName: 'Test Person', contact: [{ text: 'test@example.test' }] }, resume: { headline: 'A · B · C', stats: [['10', 'things']] as [string, string][], summary: 'S', roles: [{ title: 'T', org: 'O', dates: '2024', bullets: ['Did a thing'] }], projects: [], education: { degree: 'B.A.', school: 'U' }, skills: [['Tools', 'Excel']] as [string, string][] }, letter: { date: 'Dec 21, 2026', recipient: ['Acme'], re: 'SDR', greeting: 'Dear Acme team,', hook: ['One.', 'Two.'], stats: [], paragraphs: ['P1'] } };
    const buf = await docxBuffer(c, 'resume');
    expect(sniff(buf)).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    const z = zipInfo(buf)!; expect(z.macros).toBe(false); expect(z.totalUncompressed).toBeGreaterThan(1000);
    expect(buildDocument(c, 'letter')).toBeTruthy();
  });
});

describe('profile input validation', () => {
  it('accepts a minimal profile and defaults authorization to unknown', () => {
    const p = ProfileInput.parse({ profile: { fullName: 'Test Person' }, prefs: {} });
    expect(p.prefs.workAuthorization).toEqual({}); expect(p.profile.country).toBe('CA');
  });
  it('rejects bad work modes', () => { expect(ProfileInput.safeParse({ profile: {}, prefs: { workModes: ['moon'] } }).success).toBe(false); });
});

describe('form answers never guess sensitive facts', () => {
  const b = { profile: { contact: [{ text: 'linkedin.com/in/test', link: 'https://linkedin.com/in/test' }] }, prefs: { work_authorization: {} }, answers: [{ question: 'What is your gender?', answer: 'x' }, { question: 'Notice period', answer: '2 weeks' }] } as any;
  it('leaves authorization unanswered when the user has not stated it', () => {
    const a = answerBook(b, { answers: [] }, 'CA');
    expect(Object.keys(a).some((k) => /authori[sz]ed/.test(k))).toBe(false);
    expect(a['What is your gender?']).toBeUndefined(); expect(a['Notice period']).toBe('2 weeks');
  });
  it('uses stated authorization exactly', () => {
    const a = answerBook({ ...b, prefs: { work_authorization: { CA: { entitled: true, sponsorship: false } } } }, { answers: [{ q: 'Salary expectations', a: '$70K' }, { q: 'Why us?', a: '[confirm start date]' }] }, 'CA');
    expect(a['legally authorized to work in Canada']).toBe('Yes'); expect(a['require sponsorship']).toBe('No');
    expect(a['Salary expectations']).toBeUndefined(); expect(a['Why us?']).toBeUndefined();
  });
});

describe('automation registry and worker output', () => {
  it('only advertises filling where it was tested', () => {
    expect(canAutoFill('greenhouse')).toBe(true); expect(canAutoFill('workday')).toBe(false); expect(canAutoFill('linkedin')).toBe(false);
    expect(Object.values(REGISTRY).some((c) => c.automatedSubmission === 'live')).toBe(false);
  });
  it('parses the worker result line', () => {
    expect(parseResult('noise\n@@RESULT@@{"ok":true,"filled":[],"missing":[],"captcha":false,"submitted":false,"confirmation":"","finalUrl":"","screenshot":"","error":""}\n').ok).toBe(true);
    expect(parseResult('crash').ok).toBe(false);
  });
});
