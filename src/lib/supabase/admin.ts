import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

let admin: ReturnType<typeof createClient> | null = null;
/**
 * Service-role client. Bypasses RLS, so every call site must scope by a user_id that came
 * from a verified session or from a row already owned by that user. Never import from client code.
 */
export function supabaseAdmin() {
  if (!admin) admin = createClient(env.supabaseUrl(), env.serviceRole(), { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}
