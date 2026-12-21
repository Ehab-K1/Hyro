-- Network profiles: career history, people in common and relationship history on each contact.
-- Additive only. Row Level Security, the MFA gate and the same-owner checks on public.contacts already cover new columns.
alter table public.contacts
  add column if not exists profile jsonb not null default '{}'::jsonb,
  add column if not exists mutuals text[] not null default '{}',
  add column if not exists mutual_count int,
  add column if not exists history jsonb not null default '[]'::jsonb;

alter table public.contacts
  add constraint contacts_profile_shape check (jsonb_typeof(profile) = 'object' and octet_length(profile::text) <= 40000),
  add constraint contacts_history_shape check (jsonb_typeof(history) = 'array' and octet_length(history::text) <= 200000),
  add constraint contacts_mutuals_size check (cardinality(mutuals) <= 40),
  add constraint contacts_mutual_count_range check (mutual_count is null or mutual_count between 0 and 5000);

-- Earlier imports kept people in common inside the free-text notes. Copy them across; the notes stay as they were.
update public.contacts
   set mutuals = regexp_split_to_array(regexp_replace(notes, '^Mutuals?:\s*', ''), '\s*,\s*')
 where notes ~ '^Mutuals?:\s*\S' and position(E'\n' in notes) = 0 and mutuals = '{}';
update public.contacts
   set mutual_count = (regexp_match(notes, '^(\d{1,3}) mutual connections?$'))[1]::int
 where notes ~ '^\d{1,3} mutual connections?$' and mutual_count is null;
