import 'server-only';
import { lookup } from 'dns/promises';
import net from 'net';

// Reads a job posting straight from the applicant-tracking system's public job-board API
// where one exists (Greenhouse, Lever, Ashby, Workday). Other https pages are fetched with
// SSRF protections: https only, public IPs only, no credentials, size and time limits.

export type Posting = {
  found: boolean; open: boolean | null; platform: string;
  company?: string; title?: string; location?: string; workMode?: string; postedAt?: string;
  applyUrl?: string; description?: string; payText?: string; questions?: { label: string; required: boolean; type: string }[];
  source: string;
};

const UA = 'HyroBot/2.0 (+job posting reader for one candidate)';
const MAX_BYTES = 2_000_000;

export function detectPlatform(url: string): { platform: string; m?: Record<string, string> } {
  const u = new URL(url);
  const h = u.hostname.toLowerCase();
  let m: RegExpMatchArray | null;
  if ((h === 'job-boards.greenhouse.io' || h === 'boards.greenhouse.io') && (m = u.pathname.match(/^\/([\w-]+)\/jobs\/(\d+)/))) return { platform: 'greenhouse', m: { board: m[1], id: m[2] } };
  if (u.searchParams.get('gh_jid')) return { platform: 'greenhouse', m: { id: u.searchParams.get('gh_jid')!, board: '' } };
  if (h === 'jobs.lever.co' && (m = u.pathname.match(/^\/([\w.-]+)\/([0-9a-f-]{36})/))) return { platform: 'lever', m: { company: m[1], id: m[2] } };
  if (h === 'jobs.ashbyhq.com' && (m = u.pathname.match(/^\/([\w.%-]+)\/([0-9a-f-]{36})/))) return { platform: 'ashby', m: { org: decodeURIComponent(m[1]), id: m[2] } };
  if (/\.myworkdayjobs\.com$/.test(h) && (m = u.pathname.match(/^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/job\/(.+)$/))) return { platform: 'workday', m: { tenant: h.split('.')[0], site: m[1], path: m[2] } };
  if (h.endsWith('linkedin.com')) return { platform: 'linkedin' };
  return { platform: 'other' };
}

export function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const l = ip.toLowerCase();
  return l === '::1' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:') || l === '::';
}

/** Fetch an https URL only if its host resolves to public addresses; follows at most 3 checked redirects. */
export async function safeFetch(url: string, init: RequestInit = {}, depth = 0): Promise<Response> {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw new Error('Only https links are supported');
  if (u.username || u.password) throw new Error('Links with credentials are not allowed');
  if (net.isIP(u.hostname)) throw new Error('IP-address links are not allowed');
  const addrs = await lookup(u.hostname, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error('That address is not reachable');
  const res = await fetch(u, { ...init, redirect: 'manual', headers: { 'user-agent': UA, accept: 'application/json,text/html;q=0.9', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(12_000) });
  if (res.status >= 300 && res.status < 400) {
    if (depth >= 3) throw new Error('Too many redirects');
    const loc = res.headers.get('location'); if (!loc) throw new Error('Bad redirect');
    return safeFetch(new URL(loc, u).toString(), init, depth + 1);
  }
  return res;
}

async function readCapped(res: Response) {
  const reader = res.body?.getReader(); if (!reader) return '';
  const chunks: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > MAX_BYTES) { await reader.cancel(); break; } chunks.push(value); }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d|div|tr)>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim();
}
const decodeEntities = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export async function fetchPosting(url: string): Promise<Posting> {
  const { platform, m } = detectPlatform(url);
  try {
    if (platform === 'greenhouse' && m?.board) {
      const r = await safeFetch(`https://boards-api.greenhouse.io/v1/boards/${m.board}/jobs/${m.id}?questions=true`);
      if (r.status === 404) return { found: true, open: false, platform, source: 'greenhouse-api' };
      const j = await r.json();
      return {
        found: true, open: true, platform, source: 'greenhouse-api', title: j.title, location: j.location?.name,
        company: j.company_name, postedAt: (j.first_published ?? j.updated_at ?? '').slice(0, 10), applyUrl: j.absolute_url,
        description: htmlToText(decodeEntities(j.content ?? '')).slice(0, 15000),
        questions: (j.questions ?? []).map((q: { label: string; required: boolean; fields?: { type: string }[] }) => ({ label: q.label, required: !!q.required, type: q.fields?.[0]?.type ?? 'text' })),
      };
    }
    if (platform === 'lever' && m) {
      const r = await safeFetch(`https://api.lever.co/v0/postings/${m.company}/${m.id}`);
      if (r.status === 404) return { found: true, open: false, platform, source: 'lever-api' };
      const j = await r.json();
      const lists = (j.lists ?? []).map((l: { text: string; content: string }) => l.text + '\n' + htmlToText(l.content)).join('\n\n');
      return {
        found: true, open: true, platform, source: 'lever-api', title: j.text, location: j.categories?.location, workMode: j.workplaceType,
        postedAt: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : undefined, applyUrl: j.applyUrl ?? j.hostedUrl,
        description: [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join('\n\n').slice(0, 15000),
        payText: j.salaryRange ? `${j.salaryRange.currency} ${j.salaryRange.min}–${j.salaryRange.max} ${j.salaryRange.interval ?? ''}`.trim() : undefined,
      };
    }
    if (platform === 'ashby' && m) {
      const r = await safeFetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(m.org)}?includeCompensation=true`);
      const j = await r.json();
      const job = (j.jobs ?? []).find((x: { id: string }) => x.id === m.id);
      if (!job) return { found: true, open: false, platform, source: 'ashby-api' };
      return {
        found: true, open: true, platform, source: 'ashby-api', title: job.title, location: job.location, workMode: job.workplaceType ?? (job.isRemote ? 'remote' : undefined),
        postedAt: (job.publishedAt ?? '').slice(0, 10), applyUrl: job.applyUrl ?? job.jobUrl, description: (job.descriptionPlain ?? htmlToText(job.descriptionHtml ?? '')).slice(0, 15000),
        payText: job.compensation?.compensationTierSummary ?? job.compensation?.scrapeableCompensationSalarySummary,
      };
    }
    if (platform === 'workday' && m) {
      const host = new URL(url).hostname;
      const r = await safeFetch(`https://${host}/wday/cxs/${m.tenant}/${m.site}/job/${m.path}`, { headers: { accept: 'application/json' } });
      if (r.status === 404) return { found: true, open: false, platform, source: 'workday-cxs' };
      const j = await r.json(); const p = j.jobPostingInfo ?? {};
      return {
        found: true, open: p.canApply !== false, platform, source: 'workday-cxs', title: p.title, location: p.location,
        postedAt: undefined, applyUrl: p.externalUrl ?? url, description: htmlToText(p.jobDescription ?? '').slice(0, 15000),
      };
    }
    if (platform === 'linkedin') return { found: false, open: null, platform, source: 'blocked' };
    // Any other https page: read schema.org JobPosting if present, else visible text.
    const r = await safeFetch(url);
    if (r.status === 404 || r.status === 410) return { found: true, open: false, platform, source: 'page' };
    const html = await readCapped(r);
    const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((x) => { try { return JSON.parse(x[1]); } catch { return null; } }).flat();
    const jp = ld.flatMap((x) => (Array.isArray(x?.['@graph']) ? x['@graph'] : [x])).find((x) => x?.['@type'] === 'JobPosting');
    if (jp) {
      const loc = jp.jobLocation?.address ?? jp.jobLocation?.[0]?.address;
      const sal = jp.baseSalary?.value;
      return {
        found: true, open: jp.validThrough ? new Date(jp.validThrough) > new Date() : null, platform, source: 'jsonld', title: jp.title,
        company: jp.hiringOrganization?.name, location: [loc?.addressLocality, loc?.addressRegion, loc?.addressCountry].filter(Boolean).join(', '),
        postedAt: (jp.datePosted ?? '').slice(0, 10), description: htmlToText(decodeEntities(String(jp.description ?? ''))).slice(0, 15000),
        payText: sal ? `${jp.baseSalary.currency ?? ''} ${sal.minValue ?? sal.value ?? ''}${sal.maxValue ? '–' + sal.maxValue : ''} ${sal.unitText ?? ''}`.trim() : undefined,
        workMode: jp.jobLocationType === 'TELECOMMUTE' ? 'remote' : undefined,
      };
    }
    const text = htmlToText(html);
    return { found: text.length > 400, open: null, platform, source: 'page-text', description: text.slice(0, 15000) };
  } catch (e) {
    return { found: false, open: null, platform, source: 'error:' + ((e as Error).message ?? '').slice(0, 80) };
  }
}
