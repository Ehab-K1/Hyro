import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { env } from '@/lib/env';

/** Supabase client acting as the signed-in user: every query is filtered by RLS. */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabaseAnon(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, { ...options, httpOnly: true, secure: true, sameSite: 'lax' })); } catch { /* called from a Server Component */ }
      },
    },
  });
}

export type AuthedUser = { id: string; email: string | null; aal: 'aal1' | 'aal2' };

/** The verified user for this request, or null. Identity always comes from Supabase Auth, never from the request body. */
export async function currentUser(): Promise<AuthedUser | null> {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return { id: data.user.id, email: data.user.email ?? null, aal: (aal?.currentLevel as 'aal1' | 'aal2') ?? 'aal1' };
}
