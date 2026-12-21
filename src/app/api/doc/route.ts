import { route, body, HttpError, UUID } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanEvent, addEvent } from '@/lib/people-clean';
import { jobPatchFromV1, contactPatchFromV1, settingsPatchFromV1 } from '@/lib/v1map';

/**
 * The interface's document writes (V1 `db.doc(path).set/update`), mapped onto tables.
 * Uses the user's own session, so RLS decides what can be touched; fields are allowlisted on top.
 */
export const POST = route(async ({ user, req }) => {
  const { path, op, data } = await body<{ path: string; op: 'set' | 'update'; data: Record<string, any> }>(req);
  const [col, id] = String(path ?? '').split('/');
  if (!data || typeof data !== 'object') throw new HttpError(400, 'Bad request');
  const sb = await supabaseServer();

  if (col === 'jobs' && op === 'update' && UUID.test(id)) {
    if (data.stage === 'submitted' || data.stage === 'verify') throw new HttpError(409, 'Use “I submitted it” so Hyro can record the evidence.');
    const { out, rejected } = jobPatchFromV1(data);
    if (out.progress_clear_error) {
      delete out.progress_clear_error;
      const { data: cur } = await sb.from('jobs').select('progress').eq('id', id).maybeSingle();
      if (cur) out.progress = { ...((cur as any).progress ?? {}), error: '', failed: '' };
    }
    if (Object.keys(out).length) { const r = await sb.from('jobs').update(out as never).eq('id', id).select('id'); if (r.error || !r.data?.length) throw new HttpError(404, 'Not found'); }
    if (typeof data._note === 'string' && data._note.trim()) await sb.from('job_events').insert({ user_id: user.id, job_id: id, kind: 'you', text: data._note.slice(0, 500) } as never);
    return { ok: true, rejected };
  }
  if (col === 'contacts' && op === 'update' && UUID.test(id)) {
    const { out, rejected } = contactPatchFromV1(data);
    const event = cleanEvent(data._event);
    if (event) { const { data: cur } = await sb.from('contacts').select('history').eq('id', id).maybeSingle(); if (cur) out.history = addEvent((cur as any).history, event); }
    if (Object.keys(out).length) { const r = await sb.from('contacts').update(out as never).eq('id', id).select('id'); if (r.error) throw new HttpError(400, 'Could not save that change'); if (!r.data?.length) throw new HttpError(404, 'Not found'); }
    return { ok: true, rejected };
  }
  if (col === 'activity' && op === 'set') {
    const jobId = typeof data.jobId === 'string' && UUID.test(data.jobId) ? data.jobId : null;
    await sb.from('activity_events').insert({ user_id: user.id, kind: 'you', text: String(data.text ?? '').slice(0, 500), job_id: jobId } as never);
    return { ok: true };
  }
  if (col === 'feedback' && op === 'set') {
    const text = String(data.text ?? '').trim().slice(0, 4000);
    if (!text) throw new HttpError(400, 'Write a few words first');
    const jobId = typeof data.jobId === 'string' && UUID.test(data.jobId) ? data.jobId : null;
    const area = Array.isArray(data.area) ? data.area.slice(0, 8).map((x: unknown) => String(x).slice(0, 40)) : [];
    const r = await sb.from('feedback').insert({ user_id: user.id, text, area, view: String(data.view ?? '').slice(0, 30), job_id: jobId } as never);
    if (r.error) throw new HttpError(400, 'Could not save feedback');
    return { ok: true };
  }
  if (col === 'settings' && id === 'main') {
    if (data.mode === 'autopilot') throw new HttpError(409, 'Autopilot needs its own confirmation.');
    const { settings, profile } = settingsPatchFromV1(data);
    if (Object.keys(settings).length) { const r = await sb.from('user_settings').update(settings as never).eq('user_id', user.id); if (r.error) throw new HttpError(400, 'Could not save settings'); }
    if (Object.keys(profile).length) await sb.from('profiles').update(profile as never).eq('user_id', user.id);
    return { ok: true };
  }
  throw new HttpError(400, 'That change is not supported here');
});
