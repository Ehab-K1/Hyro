-- Facts that last: where each fact came from, what the person's own part was, and whether Hyro may use it.
-- Only adds. Undo with supabase/rollbacks/20261222000001_lasting_facts.down.sql.

alter table public.facts
  add column basis text not null default 'resume' check (basis in ('resume','document','you','ai_suggestion')),
  add column state text not null default 'done' check (state in ('done','ongoing','planned','practice')),
  add column part text check (part in ('led','did','helped','took_part')),
  add column use_rule text not null default 'applications' check (use_rule in ('applications','ask','coaching','private')),
  add column status text not null default 'active' check (status in ('active','needs_answer','revoked','duplicate')),
  add column topic text check (char_length(topic) <= 40),
  add column source_job uuid references public.jobs(id) on delete set null,
  add column confirmed_at timestamptz,
  add column old_keys text[] not null default '{}',
  add column conflicts_with uuid references public.facts(id) on delete set null,
  add column text_key text generated always as (btrim(lower(regexp_replace(text, '[^[:alnum:]]+', ' ', 'g')))) stored;

-- Existing exact repeats are set aside, not deleted, so the undo script can restore them.
update public.facts f set status = 'duplicate'
 where f.kind <> 'metric' and exists (
   select 1 from public.facts g where g.user_id = f.user_id and g.kind = f.kind and g.text_key = f.text_key
      and g.experience_id is not distinct from f.experience_id and (g.created_at, g.id) < (f.created_at, f.id));
create unique index facts_live_text_uniq on public.facts
  (user_id, coalesce(experience_id, '00000000-0000-0000-0000-000000000000'::uuid), kind, text_key)
  where status = 'active' and kind <> 'metric';

create or replace function public.check_story_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new);
begin
  if (r->>'source_job') is not null and not exists (select 1 from public.jobs j where j.id = (r->>'source_job')::uuid and j.user_id = new.user_id) then raise exception 'job belongs to another account'; end if;
  if (r->>'conflicts_with') is not null and not exists (select 1 from public.facts f where f.id = (r->>'conflicts_with')::uuid and f.user_id = new.user_id) then raise exception 'fact belongs to another account'; end if;
  return new;
end $$;
revoke all on function public.check_story_owner() from public, anon, authenticated;
create trigger facts_story_owner before insert or update on public.facts for each row execute function public.check_story_owner();

-- Setup and restore use this. It only adds and fills blanks, in one transaction. It never deletes.
create or replace function public.merge_story(p_user uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_exp int := 0; v_facts int := 0; v_n int;
begin
  insert into experiences (id, user_id, kind, title, organization, location, display_dates, description, sort_order, verified, source)
  select (x->>'id')::uuid, p_user, x->>'kind', x->>'title', coalesce(x->>'organization',''), nullif(x->>'location',''), nullif(x->>'dates',''), nullif(x->>'description',''),
         coalesce((x->>'sort')::int, 0), true, coalesce(x->>'source','user')
    from jsonb_array_elements(coalesce(p->'experiences','[]')) x;
  get diagnostics v_exp = row_count;
  update experiences e set display_dates = coalesce(e.display_dates, nullif(x->>'dates','')), description = coalesce(e.description, nullif(x->>'description','')),
         location = coalesce(e.location, nullif(x->>'location',''))
    from jsonb_array_elements(coalesce(p->'fill','[]')) x where e.id = (x->>'id')::uuid and e.user_id = p_user;
  insert into facts (id, user_id, experience_id, kind, text, metric_value, metric_label, sort_order, verified, source, basis, state, part, use_rule, topic)
  select (f->>'id')::uuid, p_user, (f->>'experience_id')::uuid, coalesce(f->>'kind','fact'), f->>'text', f->>'metric_value', f->>'metric_label', coalesce((f->>'sort')::int, 0), true,
         coalesce(f->>'source','user'), coalesce(f->>'basis','resume'), coalesce(f->>'state','done'), f->>'part', coalesce(f->>'use','applications'), f->>'topic'
    from jsonb_array_elements(coalesce(p->'facts','[]')) f
  on conflict do nothing;
  get diagnostics v_facts = row_count;
  insert into education (user_id, credential, institution, location, status, expected_date, detail, sort_order, verified)
  select p_user, x->>'credential', x->>'institution', nullif(x->>'location',''), coalesce(x->>'status','completed'), nullif(x->>'expected',''), nullif(x->>'detail',''), 0, true
    from jsonb_array_elements(coalesce(p->'education','[]')) x
   where not exists (select 1 from education e where e.user_id = p_user and lower(e.credential) = lower(x->>'credential') and lower(e.institution) = lower(x->>'institution'));
  update education e set status = x->>'status', expected_date = coalesce(nullif(x->>'expected',''), e.expected_date)
    from jsonb_array_elements(coalesce(p->'education','[]')) x where e.user_id = p_user and (x->>'status') is not null and lower(e.credential) = lower(x->>'credential') and lower(e.institution) = lower(x->>'institution');
  insert into skills (user_id, category, name, verified)
  select p_user, coalesce(nullif(x->>'category',''),'General'), x->>'name', true from jsonb_array_elements(coalesce(p->'skills','[]')) x
   where not exists (select 1 from skills s where s.user_id = p_user and lower(s.name) = lower(x->>'name')) on conflict do nothing;
  insert into certifications (user_id, name, issuer, issued_on, regulated, verified)
  select p_user, x->>'name', nullif(x->>'issuer',''), nullif(x->>'dates',''), coalesce((x->>'regulated')::boolean,false), false from jsonb_array_elements(coalesce(p->'certifications','[]')) x
   where not exists (select 1 from certifications c where c.user_id = p_user and lower(c.name) = lower(x->>'name'));
  insert into projects (user_id, title, organization, dates, description, sort_order, verified)
  select p_user, x->>'title', nullif(x->>'organization',''), nullif(x->>'dates',''), x->>'description', coalesce((x->>'sort')::int,0), true from jsonb_array_elements(coalesce(p->'projects','[]')) x
   where not exists (select 1 from projects r where r.user_id = p_user and lower(r.title) = lower(x->>'title'));
  select count(*) into v_n from facts where user_id = p_user and status = 'active';
  return jsonb_build_object('experiences', v_exp, 'facts', v_facts, 'total', v_n);
end $$;
revoke all on function public.merge_story(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_story(uuid, jsonb) to service_role;
