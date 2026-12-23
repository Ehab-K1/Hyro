import 'server-only';
import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { editFact, mergeStory, removeFact, settle, type Draft } from './facts';
import type { Experience, Fact } from './types';

type Row = Record<string, any>;
export type Story = { experiences: Experience[]; facts: Fact[] };
export const factFromRow = (r: Row): Fact => ({ id: r.id, experienceId: r.experience_id ?? null, kind: r.kind, text: r.text, basis: r.basis ?? 'resume', state: r.state ?? 'done', part: r.part ?? undefined, use: r.use_rule ?? 'applications', status: r.status ?? 'active', topic: r.topic ?? null, source: r.source, sourceJob: r.source_job ?? null, metricValue: r.metric_value ?? null, metricLabel: r.metric_label ?? null, confirmedAt: r.confirmed_at ?? null, oldKeys: r.old_keys ?? [], conflictsWith: r.conflicts_with ?? null });
const factToRow = (f: Fact): Row => ({ id: f.id, experience_id: f.experienceId, kind: f.kind, text: f.text.slice(0, 1000), basis: f.basis, state: f.state ?? 'done', part: f.part ?? null, use_rule: f.use ?? 'applications', status: f.status ?? 'active', topic: f.topic ?? null, source: f.source ?? 'user', source_job: f.sourceJob ?? null, metric_value: f.metricValue ?? null, metric_label: f.metricLabel ?? null, confirmed_at: f.confirmedAt ?? null, old_keys: f.oldKeys ?? [], conflicts_with: f.conflictsWith ?? null, verified: f.basis !== 'ai_suggestion' });
export const experienceFromRow = (r: Row): Experience => ({ id: r.id, kind: r.kind, title: r.title, organization: r.organization, start: r.start_date ?? r.display_dates?.split(/\s*(?:–|-|to)\s*/)[0] ?? null, end: r.end_date ?? r.display_dates?.split(/\s*(?:–|-|to)\s*/)[1] ?? null, dates: r.display_dates ?? null, description: r.description ?? null, location: r.location ?? null, onResume: true });

const need = async <T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data as T; };

export async function loadStory(userId: string): Promise<Story> {
  const a = supabaseAdmin();
  const [xs, fs] = await Promise.all([need<Row[]>(a.from('experiences').select('*').eq('user_id', userId).order('sort_order')), need<Row[]>(a.from('facts').select('*').eq('user_id', userId).order('sort_order'))]);
  return { experiences: xs.map(experienceFromRow), facts: fs.map(factFromRow) };
}

/** Changes one fact: new wording, private, removed, or "this one is right". Writes only the rows that changed. */
export async function changeOne(userId: string, id: string, op: { edit?: Parameters<typeof editFact>[2]; settle?: boolean; remove?: boolean }) {
  const { facts } = await loadStory(userId); if (!facts.some((f) => f.id === id && f.status !== 'revoked' && f.status !== 'duplicate')) return false;
  const now = op.remove ? removeFact(facts, id) : op.settle ? settle(facts, id) : editFact(facts, id, op.edit ?? {}, new Date().toISOString());
  const was = new Map(facts.map((f) => [f.id, JSON.stringify(f)])); const live = (f: Fact) => Number((f.status ?? 'active') === 'active');
  // Retire old rows first, so the "no exact repeats" index is never crossed halfway.
  for (const f of now.filter((x) => was.get(x.id) !== JSON.stringify(x)).sort((x, y) => live(x) - live(y))) {
    const { id: fid, ...row } = factToRow(f); await need(supabaseAdmin().from('facts').update(row as never).eq('id', fid).eq('user_id', userId).select('id'));
  }
  return true;
}

/** Setup and restore: works out what is genuinely new, then adds it in one transaction. */
export async function mergeInto(userId: string, from: { experiences: Experience[]; facts: Draft[] }, extra: Row, source: string) {
  const s = await loadStory(userId); const m = mergeStory(s, from, () => randomUUID());
  const fill = m.experiences.filter((e) => s.experiences.some((x) => x.id === e.id)).map((e) => ({ id: e.id, dates: e.dates, description: e.description, location: e.location }));
  const p = {
    experiences: m.addedExperiences.map((e, i) => ({ id: e.id, kind: e.kind, title: e.title, organization: e.organization, dates: e.dates, description: e.description, location: e.location, sort: i, source })), fill,
    facts: m.added.map((f, i) => ({ id: f.id, experience_id: f.experienceId, kind: f.kind, text: f.text, metric_value: f.metricValue, metric_label: f.metricLabel, sort: i, source, basis: f.basis, state: f.state, part: f.part, use: f.use, topic: f.topic })), ...extra,
  };
  const r = await supabaseAdmin().rpc('merge_story' as never, { p_user: userId, p } as never); if (r.error) throw new Error(r.error.message);
  return { added: m.added.length, kept: m.kept, already: m.already, stayedRemoved: m.stayedRemoved, olderIgnored: m.olderIgnored };
}
