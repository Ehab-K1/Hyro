import { route, HttpError, rateLimit, audit } from '@/lib/http';
import { intake, MAX_BYTES } from '@/lib/documents';
import { supabaseServer } from '@/lib/supabase/server';

export const maxDuration = 60;

export const POST = route(async ({ user, req }) => {
  await rateLimit(user.id, 'ui:upload', 30, 3600);
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES + 100_000) throw new HttpError(413, 'Files must be under 10 MB');
  const form = await req.formData();
  const file = form.get('file');
  const kind = String(form.get('kind') ?? 'resume');
  if (!(file instanceof File)) throw new HttpError(400, 'Choose a file');
  if (!['resume', 'cover_letter', 'transcript', 'certificate', 'other'].includes(kind)) throw new HttpError(400, 'Bad request');
  const r = await intake(user.id, kind, file.name, Buffer.from(await file.arrayBuffer()));
  await audit(user.id, 'document.uploaded', { target: r.id, req, meta: { kind, status: r.status } });
  return r;
});

export const GET = route(async () => {
  const sb = await supabaseServer();
  const { data } = await sb.from('documents').select('id,kind,original_name,mime,size_bytes,status,scan_status,created_at').neq('status', 'deleted').order('created_at', { ascending: false }).limit(100);
  return { documents: data ?? [] };
});
