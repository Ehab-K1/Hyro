import { route } from '@/lib/http';
import { loadStory } from '@/lib/story/store';

/** Every fact Hyro holds about the signed-in person, with where it came from. Removed ones are not listed. */
export const GET = route(async ({ user }) => {
  const s = await loadStory(user.id);
  return { experiences: s.experiences.map(({ id, title, organization }) => ({ id, title, organization })), facts: s.facts.filter((f) => f.status !== 'revoked' && f.status !== 'duplicate') };
});
