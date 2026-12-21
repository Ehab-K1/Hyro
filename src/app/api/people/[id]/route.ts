import { route, HttpError, audit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';

/** Removes a person and everything Hyro kept about them (their messages go with them). */
export const DELETE = route(async ({ user, req, params }) => {
  const sb = await supabaseServer();
  const r = await sb.from('contacts').delete().eq('id', params.id).select('id');
  if (r.error) throw new HttpError(400, 'Could not remove them');
  if (!r.data?.length) throw new HttpError(404, 'Not found');
  await audit(user.id, 'contact.deleted', { target: params.id, req });
  return { ok: true };
});
