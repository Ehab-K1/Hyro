import { route, HttpError } from '@/lib/http';
import { supabaseAdmin } from '@/lib/supabase/admin';

/** Screenshots Hyro took of a filled form. Only the owner can open them, through a 60-second link. */
export const GET = route(async ({ user, req }) => {
  const path = new URL(req.url).searchParams.get('path') ?? '';
  if (!path.startsWith(user.id + '/') || path.includes('..') || !/^[\w/.-]+$/.test(path)) throw new HttpError(404, 'Not found');
  const s = await supabaseAdmin().storage.from('evidence').createSignedUrl(path, 60);
  if (!s.data?.signedUrl) throw new HttpError(404, 'Not found');
  return Response.redirect(s.data.signedUrl, 302);
});
