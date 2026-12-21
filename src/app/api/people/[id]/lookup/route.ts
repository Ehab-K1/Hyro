import { route, HttpError, rateLimit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { lookupPerson } from '@/lib/people';
import { addEvent, cleanEvent, type Profile } from '@/lib/people-clean';

export const maxDuration = 120;

/** Finds career history for someone in the network. What the user typed in themselves is never overwritten. */
export const POST = route(async ({ user, params }) => {
  const sb = await supabaseServer();
  const { data } = await sb.from('contacts').select('name,title,company,linkedin,profile,history').eq('id', params.id).maybeSingle();
  if (!data) throw new HttpError(404, 'Not found');
  const c = data as { name: string; title: string; company: string; linkedin: string; profile: Profile | null; history: unknown };
  await rateLimit(user.id, 'ui:people', 15, 3600);
  const found = await lookupPerson(user.id, c);
  if (!Object.keys(found).length) return { found: false };
  const mine = c.profile ?? {};
  const profile = mine.by === 'you' ? { ...found, ...mine, links: found.links, sources: found.sources, checkedAt: found.checkedAt } : { ...mine, ...found };
  const r = await sb.from('contacts').update({ profile, history: addEvent(c.history, cleanEvent({ kind: 'lookup', text: 'Hyro read their public work pages' })!) } as never).eq('id', params.id).select('id');
  if (r.error || !r.data?.length) throw new HttpError(400, 'Could not save what was found');
  return { found: true };
});
