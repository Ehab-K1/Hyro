-- Background worker wiring (Supabase only; skipped where the extensions don't exist, e.g. local tests).
-- A token is generated inside Supabase Vault. The minute job sends it to /api/worker/tick, and the app
-- checks it with verify_worker_token(), so the secret never has to be copied anywhere.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    execute $q$
      select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'worker_token', 'Authenticates the minute worker call to /api/worker/tick')
      where not exists (select 1 from vault.secrets where name = 'worker_token')
    $q$;
  end if;
end $$;

create or replace function public.verify_worker_token(p_token text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare ok boolean := false;
begin
  if p_token is null or length(p_token) < 32 then return false; end if;
  execute 'select exists (select 1 from vault.decrypted_secrets where name = ''worker_token'' and decrypted_secret = $1)' into ok using p_token;
  return ok;
exception when others then return false;
end $$;
revoke all on function public.verify_worker_token(text) from public, anon, authenticated;
grant execute on function public.verify_worker_token(text) to service_role;

-- Schedules (or re-points) the minute job. Run once with the production URL after deploying.
create or replace function private.schedule_worker(p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_url !~ '^https://[a-z0-9.-]+/api/worker/tick$' then raise exception 'unexpected worker URL'; end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'hyro-worker-tick';
  perform cron.schedule('hyro-worker-tick', '* * * * *', format($job$
    select net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
                 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'worker_token')),
      body := '{}'::jsonb, timeout_milliseconds := 8000)
  $job$, p_url));
end $$;
revoke all on function private.schedule_worker(text) from public, anon, authenticated;
