import { z } from 'zod';
import { route, body, HttpError, rateLimit, UUID } from '@/lib/http';
import { changeOne } from '@/lib/story/store';

const Edit = z.object({ text: z.string().trim().min(3).max(1000).optional(), metricValue: z.string().trim().min(1).max(40).optional(), metricLabel: z.string().trim().min(1).max(160).optional(), use: z.enum(['applications', 'private']).optional(), thisIsRight: z.literal(true).optional() });
const change = async (userId: string, id: string, op: Parameters<typeof changeOne>[2]) => {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  await rateLimit(userId, 'ui:fact', 120, 3600);
  const ok = await changeOne(userId, id, op).catch((e: Error) => { if (/duplicate key/.test(e.message)) throw new HttpError(409, 'Hyro already has that one'); throw e; });
  if (!ok) throw new HttpError(404, 'Not found');
  return { ok: true };
};
export const PATCH = route(async ({ user, req, params }) => {
  const p = Edit.safeParse(await body(req, 10_000)); if (!p.success) throw new HttpError(400, 'Say it in a few words');
  const { thisIsRight, ...edit } = p.data;
  return change(user.id, params.id, thisIsRight ? { settle: true } : { edit });
});
/** Hyro stops using it everywhere, and running setup or restoring a backup can't bring it back. */
export const DELETE = route(async ({ user, params }) => change(user.id, params.id, { remove: true }));
