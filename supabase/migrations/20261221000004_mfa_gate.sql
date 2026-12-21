-- MFA gate at the database layer.
-- Once a user has a verified authenticator, every row of theirs requires an aal2 session,
-- even if someone uses the public anon key and a stolen password to call the API directly.

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
$$;
revoke all on function public.mfa_ok() from public;
grant execute on function public.mfa_ok() to authenticated;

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
    execute format('create policy mfa_gate on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;
