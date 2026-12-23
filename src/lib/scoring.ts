// Pure functions shared by the pipeline and tests. No I/O.

export const WEIGHTS = { skills: 25, experience: 20, comp: 15, direction: 10, fresh: 10, education: 10, location: 5, referral: 5 } as const;
type Part = keyof typeof WEIGHTS;

export type Analysis = {
  ote?: number | null; baseMin?: number | null; baseMax?: number | null; currency?: string; payText?: string;
  postedDate?: string; fit?: Partial<Record<Part, number>>; fitWhy?: Partial<Record<Part, string>>;
};

const dayDiff = (a: string, b: Date) => Math.round((b.getTime() - new Date(a + 'T12:00:00Z').getTime()) / 864e5);

/** Explainable 0–100 prioritisation score. Unknown pay and dates are treated as unknown, never as good news. */
export function computeScore(a: Analysis, floor: number | null, target: number | null, fx: (cur: string) => number = () => 1, today = new Date()) {
  const c = (x: unknown) => Math.max(0, Math.min(1, Number(x) || 0));
  const f = a.fit ?? {};
  const rate = fx(String(a.currency || '').toUpperCase());
  const est = Number(a.ote || a.baseMax || a.baseMin || 0) * rate;
  let comp: number; let compWhy: string;
  if (!est) { comp = 0.5; compWhy = 'Pay not posted, so treated as unknown (half marks).'; }
  else if (!floor) { comp = 0.6; compWhy = `${a.payText || est} posted; no pay floor set yet.`; }
  else {
    const tg = target || Math.round(floor * 1.35);
    comp = est >= tg ? 1 : est >= floor ? 0.75 : est >= floor * 0.9 ? 0.4 : 0.1;
    compWhy = `${a.payText || est} against your floor of ${floor} and target of ${tg}.`;
  }
  let fresh: number; let freshWhy: string;
  if (a.postedDate && /^\d{4}-\d{2}-\d{2}$/.test(a.postedDate)) {
    const d = dayDiff(a.postedDate, today);
    fresh = d <= 0 ? 1 : d <= 1 ? 0.9 : d <= 3 ? 0.7 : d <= 7 ? 0.5 : d <= 14 ? 0.3 : 0.1;
    freshWhy = `Posted ${a.postedDate}${d >= 0 ? ` (${d <= 0 ? 'today' : d + ' day' + (d > 1 ? 's' : '') + ' ago'})` : ''}.`;
  } else { fresh = 0.4; freshWhy = 'Posting date unknown, so it is not treated as new.'; }
  const frac: Record<Part, number> = { skills: c(f.skills), experience: c(f.experience), comp, direction: c(f.direction), fresh, education: c(f.education), location: c(f.location), referral: c(f.referral) };
  const parts = Object.fromEntries((Object.keys(WEIGHTS) as Part[]).map((k) => [k, Math.round(frac[k] * WEIGHTS[k] * 10) / 10])) as Record<Part, number>;
  const total = Math.round(Object.values(parts).reduce((s, x) => s + x, 0));
  let meetsFloor: 'yes' | 'no' | 'check' = 'check';
  if (floor) {
    if (a.ote) meetsFloor = Number(a.ote) * rate >= floor ? 'yes' : 'no';
    else if (a.baseMin && Number(a.baseMin) * rate >= floor) meetsFloor = 'yes';
    else if (a.baseMax && Number(a.baseMax) * rate < floor * 0.7) meetsFloor = 'no';
  }
  return { score: { total, parts, why: { ...(a.fitWhy ?? {}), comp: compWhy, fresh: freshWhy } }, meetsFloor };
}

export const BANNED = ['passionate', 'dynamic', 'go-getter', 'synergy', 'i am writing to express', 'i believe i would be a great fit', 'leverage', 'fast-paced environment', 'results-driven', 'team player'];

/** Flags any number in generated text that does not appear in the user's facts, the posting or research. */
export function factGuard(generated: string, sources: string, unsure: string[] = []) {
  const src = sources.toLowerCase().replace(/[,\s]/g, '');
  const out: string[] = [];
  const toks = generated.match(/\$?\d[\d,.]*(?:\s?[–-]\s?\d[\d,.]*)?(?:%|[km]\b|\+)?/gi) ?? [];
  for (const t of new Set(toks.map((x) => x.trim().replace(/[.,]+$/, '')))) {
    const n = t.toLowerCase().replace(/[,\s]/g, ''); const bare = n.replace(/[$%+km]/g, '');
    if (/^(19|20)\d\d$/.test(bare) || (bare.length < 2 && !/[%$]/.test(n))) continue;
    if (!src.includes(n) && !src.includes(bare)) out.push('Unverified number: ' + t);
  }
  const low = generated.toLowerCase();
  for (const b of BANNED) if (low.includes(b)) out.push(`Cliché: “${b}”`);
  for (const u of unsure) out.push('Hyro unsure: ' + u);
  return out.slice(0, 12);
}

type Written = { resume: { headline: string; summary: string; roles: { bullets: string[] }[]; projects?: { bullets: string[] }[] }; letter: { hook?: string[] | null; paragraphs: string[] } };
/**
 * Warnings for a finished application. It only warns; it never changes a word.
 * The job ad and company research can back up what is said about the employer, but never what is said about the person.
 */
export function applicationWarnings(c: Written, own: string, about: string, unsure: string[] = []) {
  const resume = [c.resume.headline, c.resume.summary, ...c.resume.roles.flatMap((r) => r.bullets), ...(c.resume.projects ?? []).flatMap((r) => r.bullets)];
  const letter = [...(c.letter.hook ?? []), ...c.letter.paragraphs]; const numbers = (t: string, src: string) => factGuard(t, src).filter((w) => w.startsWith('Unverified number: ')).map((w) => w.slice(19));
  const mine = [...resume, ...letter.flatMap((p) => p.split(/(?<=[.!?])\s+/)).filter((s) => /\b(I|my|me)\b/.test(s))].join(' \n ');
  const known = new Set(numbers(mine, own + ' ' + about)); const borrowed = numbers(mine, own).filter((n) => !known.has(n));
  return [...borrowed.map((n) => `“${n}” is in the job ad, not in your facts`), ...factGuard([...resume, ...letter].join(' \n '), own + ' ' + about, unsure)].slice(0, 12);
}

export function shortTitle(t: string) {
  return String(t || '').replace(/\(.*?\)/g, '').replace(/Sales Development Representative/i, 'SDR').replace(/Business Development Representative/i, 'BDR').replace(/Account Executive/i, 'AE').split(/[,|–-]/)[0].trim();
}
