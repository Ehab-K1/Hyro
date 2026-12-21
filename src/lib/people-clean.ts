// Turns whatever a search, a person or the browser supplies into the few professional fields Hyro keeps about a contact.
// Anything else (emails, phone numbers, addresses, photos, family, private accounts) is never stored.

export type Role = { title: string; org: string; dates: string };
export type Profile = {
  headline?: string; location?: string; about?: string; experience?: Role[]; education?: { school: string; credential: string }[];
  links?: { text: string; url: string; date: string }[]; sources?: string[]; checkedAt?: string; by?: 'you' | 'hyro';
};
export type Person = { name: string; title: string; company: string; linkedin: string; source: string; kind: string; why: string; profile: Profile };

export const KINDS = ['manager', 'recruiter', 'peer', 'leader', 'alumni', 'other'];
const PRIVATE = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{8,}\d/g;
const t = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(PRIVATE, (m) => (/^\d{4}\s*[-–]\s*\d{4}$/.test(m) ? m : '')).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const url = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(v) ? v.slice(0, 500) : '');
const arr = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];

export function linkedinUrl(v: unknown) {
  const m = url(v).match(/^https:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#]+)/i);
  return m ? `https://www.linkedin.com/in/${m[1]}/` : '';
}

export function cleanProfile(v: unknown): Profile {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const p = v as Record<string, unknown>; const out: Profile = {};
  if (t(p.headline, 200)) out.headline = t(p.headline, 200);
  if (t(p.location, 120)) out.location = t(p.location, 120);
  if (t(p.about, 600)) out.about = t(p.about, 600);
  const experience = arr(p.experience).map((x) => ({ title: t(x?.title, 160), org: t(x?.org, 160), dates: String(x?.dates ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) })).filter((x) => x.org).slice(0, 15);
  if (experience.length) out.experience = experience;
  const education = arr(p.education).map((x) => ({ school: t(x?.school, 160), credential: t(x?.credential, 200) })).filter((x) => x.school).slice(0, 6);
  if (education.length) out.education = education;
  const links = arr(p.links).map((x) => ({ text: t(x?.text, 240), url: url(x?.url), date: t(x?.date, 30) })).filter((x) => x.text && x.url).slice(0, 5);
  if (links.length) out.links = links;
  const sources = [...new Set((Array.isArray(p.sources) ? p.sources : []).map(url).filter(Boolean))].slice(0, 8);
  if (sources.length) out.sources = sources;
  if (typeof p.checkedAt === 'string' && !Number.isNaN(Date.parse(p.checkedAt))) out.checkedAt = new Date(p.checkedAt).toISOString();
  if (p.by === 'you' || p.by === 'hyro') out.by = p.by;
  return out;
}

/** One search result or hand-added person. Returns null when there is no usable name. */
export function cleanPerson(v: unknown): Person | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>; const name = t(p.name, 160);
  if (name.length < 2) return null;
  return {
    name, title: t(p.title, 200), company: t(p.company, 200), linkedin: linkedinUrl(p.linkedin) || linkedinUrl(p.profileUrl), source: url(p.source) || url(p.sourceUrl),
    kind: KINDS.includes(String(p.kind)) ? String(p.kind) : 'peer', why: t(p.why, 200), profile: cleanProfile(p.profile ?? p),
  };
}

export const cleanMutuals = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => t(x, 120)).filter((x, i, L) => x.length > 1 && L.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 40) : undefined;

export type Event = { at: string; kind: string; text: string; body?: string; via?: string };
const EVENT_KINDS = new Set(['request', 'accepted', 'message', 'reply', 'referral', 'referred', 'intro', 'note', 'added', 'lookup', 'status']);
/** History entry. The time is always the server's. */
export function cleanEvent(v: unknown, now = new Date()): Event | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Record<string, unknown>; const text = typeof e.text === 'string' ? e.text.trim().slice(0, 300) : '';
  if (!text) return null;
  const out: Event = { at: now.toISOString(), kind: EVENT_KINDS.has(String(e.kind)) ? String(e.kind) : 'note', text };
  if (typeof e.body === 'string' && e.body.trim()) out.body = e.body.trim().slice(0, 1500);
  if (typeof e.via === 'string' && e.via.trim()) out.via = e.via.trim().slice(0, 120);
  return out;
}
export const addEvent = (history: unknown, e: Event) => [...(Array.isArray(history) ? history : []), e].slice(-80);
