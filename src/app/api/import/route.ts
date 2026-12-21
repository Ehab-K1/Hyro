import { route, body, HttpError, audit } from '@/lib/http';
import { ProfileInput, writeProfile, V1Records, importRecords } from '@/lib/importer';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const maxDuration = 120;

/**
 * Imports the user's own Hyro backup into the signed-in account only.
 * Accepts a V2 import file ({format:'hyro-v2-import'}) or a V1 "Download a backup" file.
 */
export const POST = route(async ({ user, req }) => {
  const b = await body<Record<string, any>>(req, 8_000_000);
  let profileDone = false; let res;
  if (b.format === 'hyro-v2-import') {
    if (b.profileInput) {
      const p = ProfileInput.safeParse(b.profileInput);
      if (!p.success) throw new HttpError(400, 'The profile in this file is not valid: ' + p.error.issues.slice(0, 3).map((i) => i.path.join('.')).join(', '));
      await writeProfile(user.id, p.data, 'import'); profileDone = true;
    }
    res = await importRecords(user.id, V1Records.parse(b.records ?? {}));
  } else if (Array.isArray(b.jobs)) {
    res = await importRecords(user.id, V1Records.parse({ jobs: b.jobs, contacts: b.contacts, activity: b.activity, settings: b.settings }));
  } else throw new HttpError(400, 'This is not a Hyro backup file');
  if (profileDone) await supabaseAdmin().from('profiles').update({ onboarding: { done: true, at: new Date().toISOString(), source: 'import' } } as never).eq('user_id', user.id);
  await audit(user.id, 'data.imported', { req, meta: { ...res, profile: profileDone } });
  return { ok: true, ...res, profile: profileDone };
});
