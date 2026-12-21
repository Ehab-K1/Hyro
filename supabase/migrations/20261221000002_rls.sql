-- Row Level Security for every table. Default deny; explicit per-table policies.
-- auth.uid() comes from the verified JWT, never from a value the browser sends.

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
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Tables the user fully owns: read and write their own rows.
do $$
declare t text;
begin
  foreach t in array array[
    'experiences','facts','education','skills','certifications','projects','employers','jobs',
    'application_answers','job_events','contacts','outreach_messages','interviews','offers',
    'activity_events','feedback','ai_memory']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t||'_del', t);
  end loop;
end $$;

-- One row per user, created by the sign-up trigger: read and update only.
do $$
declare t text;
begin
  foreach t in array array['profiles','career_preferences','user_settings']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t||'_sel', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t||'_upd', t);
  end loop;
end $$;

-- Read-only to the user; written by the server (service role bypasses RLS).
do $$
declare t text;
begin
  foreach t in array array['documents','strategy_reviews','automation_permissions','approvals',
                           'background_jobs','usage_records','entitlements','audit_events']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t||'_sel', t);
  end loop;
end $$;

-- Applications: the user can record their own submission (manual mode) and read their own.
create policy applications_sel on public.applications for select to authenticated using (user_id = (select auth.uid()));
create policy applications_ins on public.applications for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.jobs j where j.id = job_id and j.user_id = (select auth.uid())));
create policy applications_upd on public.applications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Consents are append-only records.
create policy consents_sel on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy consents_ins on public.consents for insert to authenticated with check (user_id = (select auth.uid()));

-- Notifications: read and mark as read.
create policy notifications_sel on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_upd on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Connections: read and disconnect (delete) your own; creation goes through the server.
create policy connections_sel on public.connections for select to authenticated using (user_id = (select auth.uid()));
create policy connections_del on public.connections for delete to authenticated using (user_id = (select auth.uid()));

-- Contacts and jobs must only reference the same user's rows.
create or replace function public.check_same_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new); v_job uuid; v_ids uuid[];
begin
  if tg_table_name = 'jobs' and (r->>'employer_id') is not null then
    if not exists (select 1 from public.employers e where e.id = (r->>'employer_id')::uuid and e.user_id = new.user_id) then
      raise exception 'employer belongs to another account';
    end if;
  end if;
  if tg_table_name in ('job_events','application_answers','interviews','offers','outreach_messages') then
    v_job := (r->>'job_id')::uuid;
    if v_job is not null and not exists (select 1 from public.jobs j where j.id = v_job and j.user_id = new.user_id) then
      raise exception 'job belongs to another account';
    end if;
  end if;
  if tg_table_name = 'outreach_messages' then
    if not exists (select 1 from public.contacts c where c.id = (r->>'contact_id')::uuid and c.user_id = new.user_id) then
      raise exception 'contact belongs to another account';
    end if;
  end if;
  if tg_table_name = 'contacts' then
    select coalesce(array_agg(x::uuid), '{}') into v_ids from jsonb_array_elements_text(coalesce(r->'job_ids','[]'::jsonb)) x;
    if exists (select 1 from unnest(v_ids) jid where not exists
               (select 1 from public.jobs j where j.id = jid and j.user_id = new.user_id)) then
      raise exception 'job belongs to another account';
    end if;
  end if;
  if tg_table_name = 'facts' and (r->>'experience_id') is not null then
    if not exists (select 1 from public.experiences x where x.id = (r->>'experience_id')::uuid and x.user_id = new.user_id) then
      raise exception 'experience belongs to another account';
    end if;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['jobs','job_events','application_answers','interviews','offers','outreach_messages','contacts','facts']
  loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.check_same_owner()', t||'_same_owner', t);
  end loop;
end $$;

-- A user cannot hand their rows to someone else.
create or replace function public.prevent_owner_change() returns trigger
language plpgsql as $$
begin
  if new.user_id is distinct from old.user_id then raise exception 'user_id cannot change'; end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['profiles','career_preferences','user_settings','experiences','facts','education','skills',
    'certifications','projects','employers','jobs','applications','application_answers','job_events','contacts',
    'outreach_messages','interviews','offers','activity_events','feedback','ai_memory','notifications']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.prevent_owner_change()', t||'_owner_fixed', t);
  end loop;
end $$;

-- Autopilot mode can only be switched on after the server recorded the user's verified authorization.
create or replace function public.guard_autopilot_mode() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.mode = 'autopilot' and (old.mode is distinct from 'autopilot') then
    if not exists (select 1 from public.automation_permissions p where p.user_id = new.user_id and p.autopilot_enabled) then
      raise exception 'Autopilot needs verified authorization first';
    end if;
  end if;
  return new;
end $$;
create trigger user_settings_autopilot_guard before update on public.user_settings
  for each row execute function public.guard_autopilot_mode();

-- Record a submission atomically: job stage + application row + event, with duplicate prevention.
create or replace function public.record_submission(p_job uuid, p_evidence jsonb, p_method text default 'manual')
returns public.applications
language plpgsql security invoker set search_path = public as $$
declare v_app public.applications; v_ok boolean; v_job public.jobs;
begin
  select * into v_job from public.jobs where id = p_job for update;
  if not found then raise exception 'job not found'; end if;
  v_ok := coalesce(p_evidence->>'kind','unsure') <> 'unsure';
  insert into public.applications(user_id, job_id, status, method, evidence)
    values (v_job.user_id, p_job, case when v_ok then 'submitted' else 'verify' end, p_method, coalesce(p_evidence,'{}'::jsonb))
    on conflict (job_id) do update set evidence = excluded.evidence, status = excluded.status
    returning * into v_app;
  update public.jobs set stage = case when v_ok then 'submitted' else 'verify' end,
    applied_at = coalesce(applied_at, current_date), evidence = p_evidence,
    next_step = case when v_ok then 'Follow up if no reply' else 'Check for a confirmation email or the employer portal' end,
    next_date = current_date + case when v_ok then 7 else 1 end
    where id = p_job;
  insert into public.job_events(user_id, job_id, kind, text)
    values (v_job.user_id, p_job, 'submitted', case when v_ok then 'Submitted ('||coalesce(p_evidence->>'kind','')||')' else 'Possibly submitted; verification required' end);
  return v_app;
end $$;
revoke all on function public.record_submission(uuid, jsonb, text) from anon;

-- ───────────────────────── queue functions (service role only) ─────────────────────────
create or replace function public.claim_background_jobs(p_worker text, p_max int default 3)
returns setof public.background_jobs
language plpgsql security definer set search_path = public as $$
begin
  -- Recover jobs whose worker died.
  update public.background_jobs
     set status = case when attempts + 1 >= max_attempts then 'failed' else 'queued' end,
         error = coalesce(error,'') || ' [worker timeout]',
         attempts = attempts + 1, locked_at = null, locked_by = null,
         run_after = now() + make_interval(secs => 30 * power(2, attempts)::int)
   where status = 'running' and locked_at < now() - interval '12 minutes';

  return query
  update public.background_jobs b
     set status = 'running', locked_at = now(), locked_by = p_worker
   where b.id in (
     select q.id from public.background_jobs q
      where q.status = 'queued' and q.run_after <= now()
        and not exists (select 1 from public.user_settings s where s.user_id = q.user_id and s.paused
                        and q.kind in ('pipeline','discover','fill_application','submit_application'))
      order by q.run_after, q.created_at
      for update skip locked
      limit p_max)
  returning b.*;
end $$;
revoke all on function public.claim_background_jobs(text, int) from public, anon, authenticated;

create or replace function public.ai_spend_this_month(p_user uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(cost_usd), 0) from public.usage_records
   where user_id = p_user and at >= date_trunc('month', now());
$$;
revoke all on function public.ai_spend_this_month(uuid) from public, anon, authenticated;

-- Emergency stop: pausing cancels queued automation that has not started.
create or replace function public.on_pause_cancel_queue() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.paused and not old.paused then
    update public.background_jobs set status = 'cancelled', summary = 'Cancelled by pause'
     where user_id = new.user_id and status = 'queued'
       and kind in ('pipeline','discover','fill_application','submit_application');
    update public.approvals set status = 'cancelled', resolved_at = now()
     where user_id = new.user_id and status = 'pending' and kind = 'submit_application';
    insert into public.audit_events(user_id, actor, action) values (new.user_id, 'user', 'autopilot.paused');
  end if;
  return new;
end $$;
create trigger user_settings_pause after update on public.user_settings
  for each row execute function public.on_pause_cancel_queue();

-- Realtime: the app listens for changes to the user's own rows (RLS applies to realtime too).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.jobs, public.contacts, public.activity_events,
      public.background_jobs, public.approvals, public.user_settings, public.job_events, public.feedback,
      public.profiles, public.career_preferences, public.notifications;
  end if;
end $$;
