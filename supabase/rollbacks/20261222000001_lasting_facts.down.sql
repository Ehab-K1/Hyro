-- Undoes 20261222000001_lasting_facts.sql. Everything that existed before comes back exactly.
-- Anything added since is copied to private.story_rollback first, because the old tables have nowhere to keep it.
create table if not exists private.story_rollback (at timestamptz not null default now(), what text not null, row jsonb not null);
revoke all on private.story_rollback from public, anon, authenticated;
insert into private.story_rollback(what, row) select 'fact', to_jsonb(f) from public.facts f where f.basis in ('you','ai_suggestion') or f.status in ('revoked','needs_answer') or f.use_rule <> 'applications' or f.conflicts_with is not null;

drop trigger if exists facts_story_owner on public.facts;
drop function public.merge_story(uuid, jsonb);
drop function public.check_story_owner();
-- The old app can't tell a removed or private fact from a normal one, so those must not return as live facts.
delete from public.facts where status in ('revoked','needs_answer') or use_rule in ('private','coaching') or basis = 'ai_suggestion';
drop index public.facts_live_text_uniq;
alter table public.facts drop column text_key, drop column conflicts_with, drop column old_keys, drop column confirmed_at, drop column source_job,
  drop column topic, drop column status, drop column use_rule, drop column part, drop column state, drop column basis;
