import { supabaseServer } from '@/lib/supabase/server';
import Connect from './Connect';
import { Brand } from '@/components/Brand';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const { data } = await (await supabaseServer()).from('user_settings').select('account_creation_policy').maybeSingle();
  return <main className="gate" style={{ alignItems: 'start' }}><div style={{ width: '100%', maxWidth: 760 }}><div style={{ marginBottom: 14 }}><Brand /></div><Connect policy={(data as any)?.account_creation_policy ?? 'ask'} /></div></main>;
}
