import 'server-only';
import { claudeJson } from '@/lib/ai/gateway';
import { SYSTEM_PEOPLE, peopleSearchPrompt, personLookupPrompt } from '@/lib/ai/prompts';
import { cleanPerson, cleanProfile, type Person, type Profile } from '@/lib/people-clean';
import { HttpError } from '@/lib/http';

/** AI setup problems get a message the person can act on, instead of a generic failure. */
function explain(e: unknown): never {
  if (e instanceof HttpError) throw e;
  const m = (e as Error)?.message ?? '';
  if (/AI provider \w+ answered 40[13]/.test(m)) throw new HttpError(503, 'Web search needs Hyro’s AI, which isn’t connected yet. Add billing or an API key in Vercel to turn it on. The LinkedIn searches work without it.');
  if (/AI provider|unreadable|timeout|aborted/i.test(m) || (e as Error)?.name === 'TimeoutError') throw new HttpError(503, 'The search didn’t finish. Try again in a minute, or use the LinkedIn searches.');
  throw e;
}

/** Professional profiles found on public pages. Every result needs a page it was found on. */
export async function searchPeople(userId: string, q: { query: string; company?: string; role?: string }): Promise<Person[]> {
  const r = await claudeJson<{ people?: unknown[] }>({
    userId, purpose: 'people_search', system: SYSTEM_PEOPLE, webSearch: true, maxSearches: 2, maxTokens: 3500, messages: [{ role: 'user', content: peopleSearchPrompt(q) }],
  }).catch(explain);
  const seen = new Set<string>();
  return (r.people ?? []).map(cleanPerson).filter((p): p is Person => !!p && !!(p.source || p.linkedin))
    .filter((p) => { const k = (p.linkedin || p.name + '|' + p.company).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
}

/** Career history for one person already in the network, from public pages only. */
export async function lookupPerson(userId: string, c: { name: string; title?: string | null; company?: string | null; linkedin?: string | null }): Promise<Profile> {
  const r = await claudeJson<{ found?: boolean }>({
    userId, purpose: 'people_lookup', system: SYSTEM_PEOPLE, webSearch: true, maxSearches: 2, maxTokens: 3000, messages: [{ role: 'user', content: personLookupPrompt(c) }],
  }).catch(explain);
  const p = cleanProfile(r);
  // Facts about a person without a page behind them are not kept.
  if (!r.found || !p.sources?.length) return {};
  return { ...p, checkedAt: new Date().toISOString(), by: 'hyro' };
}
