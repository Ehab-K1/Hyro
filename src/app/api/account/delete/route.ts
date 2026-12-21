import { route, body, HttpError, audit } from '@/lib/http';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

async function wipe(bucket: string, prefix: string) {
  const a = supabaseAdmin();
  for (let i = 0; i < 50; i++) {
    const { data } = await a.storage.from(bucket).list(prefix, { limit: 100 });
    if (!data?.length) return;
    const files = data.filter((f) => f.id).map((f) => `${prefix}/${f.name}`);
    for (const d of data.filter((f) => !f.id)) await wipe(bucket, `${prefix}/${d.name}`);
    if (files.length) await a.storage.from(bucket).remove(files); else return;
  }
}

/** Permanently deletes the account, every row (cascade) and every stored file. Needs the typed confirmation, and MFA when enrolled. */
export const POST = route(async ({ user, req }) => {
  const { confirm } = await body<{ confirm: string }>(req);
  if (confirm !== 'DELETE MY ACCOUNT') throw new HttpError(400, 'Type DELETE MY ACCOUNT to confirm');
  const sb = await supabaseServer();
  const f = await sb.auth.mfa.listFactors();
  if ((f.data?.totp ?? []).some((x) => x.status === 'verified') && user.aal !== 'aal2') throw new HttpError(403, 'Confirm with your authenticator code first');
  await audit(user.id, 'account.deleted', { req });
  await wipe('documents', user.id); await wipe('evidence', user.id);
  const { error } = await supabaseAdmin().auth.admin.deleteUser(user.id);
  if (error) throw new Error('delete failed');
  await sb.auth.signOut();
  return { ok: true };
});
