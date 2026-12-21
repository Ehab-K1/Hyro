-- Hardening after Supabase's security advisor:
-- 1) trigger functions are not callable through the API (triggers still fire),
-- 2) the MFA check lives in a schema the API doesn't expose,
-- 3) fixed search_path on every function.

do $$
declare f text;
begin
  foreach f in array array['check_same_owner()','enforce_signup_allowlist()','guard_autopilot_mode()','handle_new_user()',
                           'on_pause_cancel_queue()','touch_updated_at()','prevent_owner_change()']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
alter function public.touch_updated_at() set search_path = public;
alter function public.prevent_owner_change() set search_path = public;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
$$;
revoke all on function private.mfa_ok() from public, anon;
grant execute on function private.mfa_ok() to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','career_preferences','user_settings','experiences','facts','education','skills',
    'certifications','projects','documents','employers','jobs','applications','application_answers',
    'job_events','contacts','outreach_messages','interviews','offers','activity_events','feedback',
    'strategy_reviews','ai_memory','consents','notifications','automation_permissions','connections',
    'approvals','background_jobs','usage_records','entitlements','audit_events']
  loop
    execute format('drop policy if exists mfa_gate on public.%I', t);
    execute format('create policy mfa_gate on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;
drop function if exists public.mfa_ok();

-- The queue is polled, not streamed: keep row changes out of the realtime publication.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime drop table public.jobs, public.contacts, public.activity_events,
      public.background_jobs, public.approvals, public.user_settings, public.job_events, public.feedback,
      public.profiles, public.career_preferences, public.notifications;
  end if;
end $$;
