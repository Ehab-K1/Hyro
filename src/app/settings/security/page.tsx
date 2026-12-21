import { redirect } from 'next/navigation';
import { supabaseServer, currentUser } from '@/lib/supabase/server';
import Security from './Security';
import { Brand } from '@/components/Brand';

export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await currentUser();
  if (!u) redirect('/login?next=/settings/security');
  const q = await searchParams;
  const f = await (await supabaseServer()).auth.mfa.listFactors();
  const factor = (f.data?.totp ?? []).find((x) => x.status === 'verified');
  return <main className="gate" style={{ alignItems: 'start' }}><div style={{ width: '100%', maxWidth: 760 }}><div style={{ marginBottom: 14 }}><Brand /></div><Security email={u.email ?? ''} mfa={!!factor} aal={u.aal} factorId={factor?.id ?? ''} reset={!!q.reset} next={q.next ?? ''} /></div></main>;
}
