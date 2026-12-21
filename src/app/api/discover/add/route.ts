import { route, body, HttpError } from '@/lib/http';
import { addJobs, type Found } from '@/lib/discovery';
import { enqueue } from '@/lib/queue';

export const POST = route(async ({ user, req }) => {
  const { items, score } = await body<{ items: Found[]; score?: boolean }>(req);
  if (!Array.isArray(items) || !items.length || items.length > 10) throw new HttpError(400, 'Nothing to add');
  const clean = items.filter((x) => x && typeof x.url === 'string' && /^https:\/\//.test(x.url) && x.company && x.title)
    .map((x) => ({ company: String(x.company).slice(0, 200), title: String(x.title).slice(0, 300), url: x.url.slice(0, 2000), location: String(x.location ?? '').slice(0, 200), workMode: String(x.workMode ?? '').slice(0, 40), postedDate: String(x.postedDate ?? ''), payText: String(x.payText ?? '').slice(0, 200), why: String(x.why ?? '').slice(0, 300), open: x.open ?? null }));
  const ids = await addJobs(user.id, clean, 'Hyro search');
  if (score) for (const id of ids) await enqueue(user.id, 'evaluate', { jobId: id, idem: `evaluate:${id}` });
  return { ids };
});
