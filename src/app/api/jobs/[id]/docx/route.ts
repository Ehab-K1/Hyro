import { route, HttpError } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { docxBuffer, docxName, type Content } from '@/lib/docs/docx';

export const GET = route(async ({ req, params }) => {
  const kind = new URL(req.url).searchParams.get('kind') === 'letter' ? 'letter' : 'resume';
  const sb = await supabaseServer();
  const { data } = await sb.from('jobs').select('content').eq('id', params.id).maybeSingle();
  const c = (data as { content: Content | null } | null)?.content;
  if (!c) throw new HttpError(404, 'No document yet');
  const buf = await docxBuffer(c, kind);
  return new Response(new Uint8Array(buf), { headers: {
    'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'content-disposition': `attachment; filename="${docxName(c, kind)}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
  } });
});
