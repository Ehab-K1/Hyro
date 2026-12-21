import { route, HttpError, audit } from '@/lib/http';
import { signedDownload, removeDocument } from '@/lib/documents';

export const GET = route(async ({ user, params }) => {
  const url = await signedDownload(user.id, params.id);
  if (!url) throw new HttpError(404, 'Not found');
  return Response.redirect(url, 302);
});
export const DELETE = route(async ({ user, req, params }) => {
  if (!(await removeDocument(user.id, params.id))) throw new HttpError(404, 'Not found');
  await audit(user.id, 'document.deleted', { target: params.id, req });
  return { ok: true };
});
