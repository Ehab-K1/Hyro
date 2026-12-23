import { content, factKey, numbers, overlap } from './words';
import type { Experience, Fact, Part, State } from './types';

/**
 * Keeping the story straight: no duplicates, no silent contradictions, nothing lost when setup runs again,
 * and nothing the person removed ever coming back.
 */
export type Draft = Omit<Fact, 'id' | 'status'>;
export type Conflict = { kind: 'part' | 'said_not' | 'number' | 'finished'; say: string };
export type AddResult = { facts: Fact[]; outcome: 'added' | 'already' | 'conflict' | 'removed_before'; fact: Fact; other?: Fact; conflict?: Conflict };

const PART: Record<Part, number> = { took_part: 1, helped: 2, did: 3, led: 4 };
const DONE: Record<State, number> = { planned: 0, practice: 1, ongoing: 2, done: 3 };
const NOT = /\b(never|not|no|didn'?t|did not|don'?t|haven'?t|wasn'?t|without)\b/i;
const live = (f: Fact) => { const s = f.status ?? 'active'; return s === 'active' || s === 'needs_answer'; };
const samePlace = (a: { experienceId: string | null }, b: { experienceId: string | null }) => a.experienceId === b.experienceId || !a.experienceId || !b.experienceId;
const isNot = (f: Pick<Fact, 'kind' | 'text'>) => f.kind === 'not_on_record' || NOT.test(f.text);

export function conflictBetween(a: Draft, b: Draft): Conflict | null {
  const alike = overlap(a.text.replace(NOT, ' '), b.text.replace(NOT, ' '));
  if (isNot(a) !== isNot(b)) {
    const neg = isNot(a) ? a : b; const pos = isNot(a) ? b : a; const n = content(neg.text.replace(NOT, ' ')); const p = new Set(content(pos.text));
    const hit = n.length > 0 && n.filter((w) => p.has(w)).length / n.length >= 0.6;
    if (hit || (a.topic && a.topic === b.topic && samePlace(a, b))) return { kind: 'said_not', say: 'You told Hyro both that you did this and that you didn’t.' };
    return null;
  }
  if (!samePlace(a, b)) return null;
  const same = (a.topic && a.topic === b.topic) || alike >= 0.6;
  if (!same) return null;
  const na = numbers(a.text); const nb = numbers(b.text);
  if (na.length && nb.length && alike >= 0.6) {
    const clash = na.find((x) => nb.some((y) => y.unit === x.unit && y.noun === x.noun && y.value !== x.value) && !nb.some((y) => y.unit === x.unit && y.value === x.value));
    if (clash) return { kind: 'number', say: 'You gave Hyro two different numbers for this.' };
  }
  if (a.part && b.part && a.part !== b.part) return { kind: 'part', say: 'You told Hyro two different things about your part in this.' };
  if ((a.state ?? 'done') !== (b.state ?? 'done') && alike >= 0.6) return { kind: 'finished', say: 'You told Hyro both that this is finished and that it isn’t.' };
  return null;
}
/** Until the person settles it, the smaller claim is the one Hyro may use. */
export function smaller(a: Fact, b: Fact, kind: Conflict['kind']): Fact {
  if (kind === 'said_not') return isNot(a) ? a : b;
  if (kind === 'part') return PART[a.part ?? 'did'] <= PART[b.part ?? 'did'] ? a : b;
  if (kind === 'finished') return DONE[a.state ?? 'done'] <= DONE[b.state ?? 'done'] ? a : b;
  const v = (f: Fact) => Math.max(...numbers(f.text).map((n) => n.value), 0); return v(a) <= v(b) ? a : b;
}

const sameFact = (a: Pick<Fact, 'text' | 'experienceId'>, b: Pick<Fact, 'text' | 'experienceId'>) => factKey(a.text) === factKey(b.text) && samePlace(a, b);

export function addFact(facts: Fact[], d: Draft, id: string): AddResult {
  const fact: Fact = { use: 'applications', state: 'done', ...d, id, status: 'active' };
  const gone = facts.find((f) => f.status === 'revoked' && sameFact(f, d));
  // Something they removed only returns if they say it again themselves.
  if (gone && d.basis !== 'you') return { facts, outcome: 'removed_before', fact: gone };
  const twin = facts.find((f) => live(f) && f.kind !== 'metric' && isNot(f) === isNot(d as Fact) && sameFact(f, d) && (f.part ?? null) === (d.part ?? f.part ?? null) && (f.state ?? 'done') === (d.state ?? 'done'));
  if (twin) {
    const better = d.basis === 'you' && twin.basis !== 'you' ? { ...twin, basis: 'you' as const, confirmedAt: d.confirmedAt ?? null } : twin;
    return { facts: facts.map((f) => (f.id === twin.id ? better : f)), outcome: 'already', fact: better };
  }
  for (const o of facts.filter((f) => live(f) && f.kind !== 'metric')) {
    const c = conflictBetween(d, o); if (!c) continue;
    const keep = smaller(fact, o, c.kind); const wait = keep.id === fact.id ? o : fact;
    const next = [...facts, fact].map((f) => (f.id === keep.id ? { ...f, status: 'active' as const, conflictsWith: wait.id } : f.id === wait.id ? { ...f, status: 'needs_answer' as const, conflictsWith: keep.id } : f));
    return { facts: next, outcome: 'conflict', fact: next.find((f) => f.id === id)!, other: next.find((f) => f.id === o.id)!, conflict: c };
  }
  return { facts: [...facts, fact], outcome: 'added', fact };
}

/** The person picks which version is right. The other one is retired and won't come back. */
export function settle(facts: Fact[], rightId: string): Fact[] {
  const right = facts.find((f) => f.id === rightId); if (!right?.conflictsWith) return facts;
  return facts.map((f) => f.id === rightId ? { ...f, status: 'active' as const, conflictsWith: null, basis: 'you' as const, oldKeys: [...(f.oldKeys ?? []), factKey(facts.find((x) => x.id === right.conflictsWith)?.text ?? '')] } : f.id === right.conflictsWith ? { ...f, status: 'revoked' as const, conflictsWith: null } : f);
}
export function editFact(facts: Fact[], id: string, patch: Partial<Pick<Fact, 'text' | 'part' | 'state' | 'use' | 'metricValue' | 'metricLabel'>>, at?: string): Fact[] {
  return facts.map((f) => f.id !== id ? f : { ...f, ...patch, basis: patch.text ?? patch.part ?? patch.state ?? patch.metricValue ?? patch.metricLabel ? 'you' as const : f.basis, confirmedAt: at ?? f.confirmedAt ?? null, oldKeys: patch.text && patch.text !== f.text ? [...new Set([...(f.oldKeys ?? []), factKey(f.text)])] : f.oldKeys });
}
/** Removing keeps a marker with no other use, so a restore or a second setup can't bring the fact back. */
export const removeFact = (facts: Fact[], id: string): Fact[] => facts.map((f) => (f.id === id ? { ...f, status: 'revoked' as const, conflictsWith: null } : f.conflictsWith === id ? { ...f, status: 'active' as const, conflictsWith: null } : f));

const norm = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(inc|ltd|llc|corp|co|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
export type Merge = {
  experiences: Experience[]; facts: Fact[];
  added: Fact[]; addedExperiences: Experience[]; kept: number; already: number; stayedRemoved: number; olderIgnored: number;
};
/**
 * Setup run again, or a backup restored. Adds what is new and touches nothing else.
 * Facts the person confirmed, corrected or removed always win over what the file says.
 */
export function mergeStory(have: { experiences: Experience[]; facts: Fact[] }, from: { experiences: Experience[]; facts: Draft[]; }, newId: () => string, keepIds = false): Merge {
  const experiences = [...have.experiences]; const map = new Map<string, string>(); const addedExperiences: Experience[] = [];
  for (const x of from.experiences) {
    const hit = experiences.find((e) => norm(e.organization) === norm(x.organization) && norm(e.title) === norm(x.title))
      ?? experiences.find((e) => norm(e.organization) && norm(e.organization) === norm(x.organization) && overlap(e.title, x.title) >= 0.5);
    if (hit) { map.set(x.id, hit.id); const i = experiences.indexOf(hit); experiences[i] = { ...hit, dates: hit.dates || x.dates, start: hit.start || x.start, end: hit.end || x.end, description: hit.description || x.description, location: hit.location || x.location, onResume: hit.onResume || x.onResume }; continue; }
    const e = { ...x, id: keepIds && !experiences.some((y) => y.id === x.id) ? x.id : newId() }; experiences.push(e); addedExperiences.push(e); map.set(x.id, e.id);
  }
  let facts = [...have.facts]; const added: Fact[] = []; let already = 0; let stayedRemoved = 0; let olderIgnored = 0;
  for (const d of from.facts) {
    const draft: Draft = { ...d, experienceId: d.experienceId ? map.get(d.experienceId) ?? null : null };
    const key = factKey(draft.text);
    if (facts.some((f) => f.status === 'revoked' && factKey(f.text) === key && samePlace(f, draft))) { stayedRemoved++; continue; }
    if (facts.some((f) => f.oldKeys?.includes(key) && samePlace(f, draft))) { olderIgnored++; continue; }
    if (facts.some((f) => live(f) && factKey(f.text) === key && samePlace(f, draft) && (f.metricValue ?? '') === (draft.metricValue ?? ''))) { already++; continue; }
    if (draft.kind !== 'metric' && facts.some((f) => live(f) && f.basis === 'you' && f.kind !== 'metric' && conflictBetween(draft, f))) { olderIgnored++; continue; }
    const fact: Fact = { use: 'applications', state: 'done', ...draft, id: newId(), status: 'active' };
    facts = [...facts, fact]; added.push(fact);
  }
  return { experiences, facts, added, addedExperiences, kept: have.facts.length, already, stayedRemoved, olderIgnored };
}
