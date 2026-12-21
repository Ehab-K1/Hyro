import { route, body, HttpError, rateLimit } from '@/lib/http';
import { searchPeople } from '@/lib/people';

export const maxDuration = 120;

/** Live search of public professional pages. Nothing is saved until the person adds someone. */
export const POST = route(async ({ user, req }) => {
  const b = await body<{ query: string; company?: string; role?: string }>(req, 5_000);
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const query = s(b.query, 200);
  if (query.length < 2) throw new HttpError(400, 'Type a name, company or job title');
  await rateLimit(user.id, 'ui:people', 15, 3600);
  return { people: await searchPeople(user.id, { query, company: s(b.company, 120), role: s(b.role, 160) }) };
});
