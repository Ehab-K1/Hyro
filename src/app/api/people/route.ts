import { route, body, HttpError, UUID } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanPerson, cleanMutuals, cleanEvent } from '@/lib/people-clean';

/** Adds one person to the signed-in user's network (RLS applies). Someone already there is linked to the job instead of duplicated. */
export const POST = route(async ({ user, req }) => {
  const b = await body<{ person: unknown; mutuals?: unknown; jobIds?: unknown; forRole?: unknown; from?: string }>(req, 60_000);
  const p = cleanPerson(b.person);
  if (!p) throw new HttpError(400, 'Add their name first');
  if (!p.company) throw new HttpError(400, 'Add where they work');
  const jobIds = (Array.isArray(b.jobIds) ? b.jobIds : []).filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 20);
  const sb = await supabaseServer();
  const find = async (col: string, v: string) => {
    let q = sb.from('contacts').select('id,job_ids').eq(col, v); if (col === 'name') q = q.eq('company', p.company);
    return (await q.limit(1).maybeSingle()).data as { id: string; job_ids: string[] } | null;
  };
  const ex = (p.linkedin ? await find('linkedin', p.linkedin) : null) ?? (await find('name', p.name));
  if (ex) {
    const ids = [...new Set([...(ex.job_ids ?? []), ...jobIds])];
    if (ids.length !== (ex.job_ids ?? []).length) await sb.from('contacts').update({ job_ids: ids } as never).eq('id', ex.id);
    return { id: ex.id, existing: true };
  }
  const byYou = b.from !== 'search';
  const { data, error } = await sb.from('contacts').insert({
    user_id: user.id, name: p.name, company: p.company, title: p.title, kind: p.kind, why: p.why, linkedin: p.linkedin || null, status: 'To send', job_ids: jobIds,
    for_role: typeof b.forRole === 'string' ? b.forRole.slice(0, 160) : null, source: byYou ? 'Added by you' : p.source, verified: byYou,
    profile: { ...p.profile, by: byYou ? 'you' : 'hyro', ...(byYou ? {} : { checkedAt: new Date().toISOString(), sources: [...new Set([...(p.profile.sources ?? []), p.source].filter(Boolean))] }) },
    mutuals: cleanMutuals(b.mutuals) ?? [], history: [cleanEvent({ kind: 'added', text: byYou ? 'You added them to your network' : 'Added from a web search' })],
  } as never).select('id').maybeSingle();
  if (error || !data) throw new HttpError(400, 'Could not add that person');
  return { id: (data as { id: string }).id };
});
