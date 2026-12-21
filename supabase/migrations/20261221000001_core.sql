-- Hyro V2 core schema.
-- Every private row carries user_id and is protected by Row Level Security.
-- The browser talks to these tables with the user's own JWT (anon key + session);
-- privileged writes (AI results, queue, approvals execution, usage, audit) happen
-- server-side with the service role, which always scopes by the row's user_id.

create extension if not exists pgcrypto;

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ───────────────────────── access control ─────────────────────────
-- Registration is invite-only: an email must be on this list before sign-up succeeds.
create table public.signup_allowlist (
  email text primary key check (email = lower(email)),
  invited_by uuid,
  note text,
  created_at timestamptz not null default now()
);
alter table public.signup_allowlist enable row level security; -- no policies: service role only

create table public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security; -- no policies: service role only

create or replace function public.enforce_signup_allowlist() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.signup_allowlist where email = lower(new.email)) then
    raise exception 'Registration is by invitation only' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger enforce_signup_allowlist before insert on auth.users
  for each row execute function public.enforce_signup_allowlist();

-- ───────────────────────── profile ─────────────────────────
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  full_name text check (char_length(full_name) <= 120),
  headline text check (char_length(headline) <= 200),
  contact jsonb not null default '[]'::jsonb,          -- [{text, link?}] shown on documents
  country text not null default 'CA' check (char_length(country) = 2),
  region text,
  city text,
  currency text not null default 'CAD' check (char_length(currency) = 3),
  timezone text not null default 'America/Toronto',
  locale text not null default 'en-CA',
  date_format text not null default 'MMM d, yyyy',
  career_stage text check (career_stage in ('student','intern','new_grad','entry','experienced','career_changer','manager','executive','freelancer','contractor','returning')),
  industries text[] not null default '{}',
  experience_mode text not null default 'standard' check (experience_mode in ('focus','standard','advanced')),
  voice_notes text check (char_length(voice_notes) <= 2000), -- how the user wants to sound
  document_rules jsonb not null default '{}'::jsonb,         -- e.g. {resumePages:2, bulletCounts:{...}}
  onboarding jsonb not null default '{"done":false,"step":1}'::jsonb,
  mission_start date,
  legacy_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create table public.career_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role_families text[] not null default '{}',
  target_roles text[] not null default '{}',
  excluded_roles text[] not null default '{}',
  industries text[] not null default '{}',
  excluded_employers text[] not null default '{}',
  min_total_comp numeric check (min_total_comp >= 0),
  target_total_comp numeric check (target_total_comp >= 0),
  min_base numeric check (min_base >= 0),
  comp_currency text not null default 'CAD',
  comp_period text not null default 'year' check (comp_period in ('year','month','hour')),
  commission_preference text check (commission_preference in ('fine','salary','heavy')),
  work_modes text[] not null default '{}',
  locations jsonb not null default '[]'::jsonb,
  max_commute_min int check (max_commute_min between 0 and 600),
  employment_types text[] not null default '{}',
  -- Work authorization is a per-country statement the user makes; Hyro never infers it.
  work_authorization jsonb not null default '{}'::jsonb,   -- {"CA":{"entitled":true,"sponsorship":false}}
  start_availability text,
  eeo_policy text not null default 'decline' check (eeo_policy in ('decline','ask')),
  tool_experience jsonb not null default '{}'::jsonb,       -- {"salesforce":"none"}
  languages jsonb not null default '[]'::jsonb,
  notes text check (char_length(notes) <= 4000),
  extra jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger career_preferences_touch before update on public.career_preferences for each row execute function public.touch_updated_at();

create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mode text not null default 'assisted' check (mode in ('manual','assisted','autopilot')),
  paused boolean not null default false,
  daily_prepare_limit int not null default 5 check (daily_prepare_limit between 0 and 50),
  prepare_threshold int not null default 75 check (prepare_threshold between 0 and 100),
  discovery_schedule text[] not null default '{06:43,11:43,15:43}',
  account_creation_policy text not null default 'ask' check (account_creation_policy in ('ask','approved_portals','never')),
  notification_prefs jsonb not null default '{"push":false,"email":true,"lockscreenDetails":false}'::jsonb,
  automations jsonb not null default '[]'::jsonb,          -- health list written by the server
  next jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger user_settings_touch before update on public.user_settings for each row execute function public.touch_updated_at();

-- ───────────────────────── career facts (the fact bank) ─────────────────────────
create table public.experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'employment' check (kind in ('employment','business','volunteer','internship','contract','freelance')),
  title text not null check (char_length(title) <= 160),
  organization text not null check (char_length(organization) <= 160),
  location text,
  start_date text, end_date text, display_dates text,
  description text,
  sort_order int not null default 0,
  verified boolean not null default false,
  source text not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index experiences_user_idx on public.experiences(user_id, sort_order);
create trigger experiences_touch before update on public.experiences for each row execute function public.touch_updated_at();

create table public.facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  experience_id uuid references public.experiences(id) on delete cascade,
  kind text not null default 'fact' check (kind in ('fact','metric','achievement','leadership','story','not_on_record')),
  text text not null check (char_length(text) <= 1000),
  metric_value text,          -- e.g. "183%" for stat bands
  metric_label text,
  sort_order int not null default 0,
  verified boolean not null default false,
  source text not null default 'user',
  created_at timestamptz not null default now()
);
create index facts_user_idx on public.facts(user_id, kind, sort_order);

create table public.education (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  credential text not null,           -- exact wording for documents
  institution text not null,
  location text,
  status text not null default 'completed' check (status in ('completed','in_progress','incomplete')),
  expected_date text,
  detail text,
  sort_order int not null default 0,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index education_user_idx on public.education(user_id, sort_order);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'General',
  name text not null check (char_length(name) <= 200),
  verified boolean not null default false,
  unique (user_id, category, name)
);

create table public.certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  issuer text,
  issued_on text, expires_on text,
  regulated boolean not null default false,  -- a licence a job may legally require
  verified boolean not null default false,   -- only true when the user confirmed it (or uploaded proof)
  document_id uuid,
  created_at timestamptz not null default now()
);
create index certifications_user_idx on public.certifications(user_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, organization text, dates text, description text,
  verified boolean not null default false,
  sort_order int not null default 0
);
create index projects_user_idx on public.projects(user_id);

-- ───────────────────────── documents ─────────────────────────
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('resume','cover_letter','transcript','certificate','generated_resume','generated_letter','evidence','other')),
  storage_path text not null unique,        -- documents/<user_id>/<random uuid>, never the original name
  original_name text check (char_length(original_name) <= 255),
  mime text not null check (mime in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg')),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 10485760),
  sha256 text not null,
  status text not null default 'quarantined' check (status in ('quarantined','processing','text_extracted','clean','rejected','deleted')),
  scan_status text not null default 'not_scanned' check (scan_status in ('not_scanned','clean','infected','error')),
  extracted_text text,
  version int not null default 1,
  parent_id uuid references public.documents(id) on delete set null,
  job_id uuid,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index documents_user_idx on public.documents(user_id, kind, created_at desc);

-- ───────────────────────── employers, jobs, applications ─────────────────────────
create table public.employers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  domain text,
  careers_url text,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  employer_id uuid references public.employers(id) on delete set null,
  legacy_id text,
  company text not null default '' check (char_length(company) <= 200),
  title text not null default '' check (char_length(title) <= 300),
  url text not null default '' check (url = '' or url ~ '^https://'),
  apply_url text not null default '' check (apply_url = '' or apply_url ~ '^https://'),
  platform text,                                  -- greenhouse | lever | ashby | workday | other
  source text,
  location text, work_mode text, employment_type text, req_id text,
  posted_at date, closing_date text,
  discovered_at timestamptz not null default now(),
  pay jsonb not null default '{}'::jsonb,
  meets_floor text not null default 'check' check (meets_floor in ('yes','no','check')),
  family text,
  stage text not null default 'discovered' check (stage in ('discovered','evaluated','preparing','review','ready','submitted','verify','screening','interviewing','final','offer','accepted','rejected','noreply','withdrawn','archived')),
  fit10 int check (fit10 between 1 and 10),
  score_total int check (score_total between 0 and 100),
  score jsonb,
  summary text, angle text, risk text,
  requirements jsonb not null default '[]'::jsonb,
  keywords text[] not null default '{}',
  eligibility jsonb not null default '{}'::jsonb,
  research jsonb not null default '{}'::jsonb,
  jd_text text check (char_length(jd_text) <= 30000),
  content jsonb,                                   -- tailored resume + letter (structured)
  answers jsonb not null default '[]'::jsonb,
  outreach jsonb not null default '{}'::jsonb,
  prep jsonb,
  files jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  next_step text, next_date date,
  applied_at date,
  evidence jsonb,
  snoozed_until date,
  progress jsonb not null default '{"done":[]}'::jsonb,
  gate_override boolean not null default false,
  verified boolean not null default false,
  notes text check (char_length(notes) <= 8000),
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index jobs_user_url_uniq on public.jobs(user_id, url) where url <> '';
create unique index jobs_user_legacy_uniq on public.jobs(user_id, legacy_id); -- NULLs never collide; non-partial so upserts can target it
create index jobs_user_stage_idx on public.jobs(user_id, stage);
create index jobs_user_updated_idx on public.jobs(user_id, updated_at desc);
create index jobs_user_next_idx on public.jobs(user_id, next_date) where next_date is not null;
create trigger jobs_touch before update on public.jobs for each row execute function public.touch_updated_at();

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  status text not null default 'submitted' check (status in ('submitted','verify','withdrawn')),
  method text not null default 'manual' check (method in ('manual','assisted','autopilot')),
  submitted_at timestamptz not null default now(),
  evidence jsonb not null default '{}'::jsonb,
  resume_document_id uuid references public.documents(id) on delete set null,
  letter_document_id uuid references public.documents(id) on delete set null,
  connection_id uuid,
  created_at timestamptz not null default now(),
  unique (job_id)                                   -- one application per job: duplicate prevention
);
create index applications_user_idx on public.applications(user_id, submitted_at desc);

create table public.application_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete cascade,
  question text not null,
  answer text not null,
  reusable boolean not null default false,          -- saved to the user's answer library
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index application_answers_user_idx on public.application_answers(user_id, reusable);

create table public.job_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null default 'note',
  text text not null check (char_length(text) <= 1000)
);
create index job_events_job_idx on public.job_events(user_id, job_id, at);

-- ───────────────────────── networking ─────────────────────────
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  legacy_id text,
  name text not null check (char_length(name) <= 160),
  company text not null default '',
  title text, for_role text,
  kind text not null default 'peer' check (kind in ('manager','recruiter','peer','leader','alumni','other')),
  status text not null default 'To send' check (status in ('To send','Next batch','Request sent','Connected','Messaged','Replied','Referral asked','Referred','Not now','No reply')),
  why text, note text check (char_length(note) <= 300),
  linkedin text check (linkedin is null or linkedin = '' or linkedin ~ '^https://'),
  source text,
  verified boolean not null default false,
  job_ids uuid[] not null default '{}',
  sent_on date, next_step text, next_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index contacts_user_legacy_uniq on public.contacts(user_id, legacy_id);
create unique index contacts_user_profile_uniq on public.contacts(user_id, linkedin) where linkedin is not null and linkedin <> '';
create index contacts_user_status_idx on public.contacts(user_id, status);
create index contacts_job_ids_idx on public.contacts using gin (job_ids);
create trigger contacts_touch before update on public.contacts for each row execute function public.touch_updated_at();

create table public.outreach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  channel text not null default 'linkedin',
  kind text not null default 'connection_note',
  body text not null check (char_length(body) <= 3000),
  status text not null default 'draft' check (status in ('draft','approved','sent','failed','cancelled')),
  approved_at timestamptz, sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index outreach_user_idx on public.outreach_messages(user_id, status);

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  stage text not null default 'screening',
  scheduled_at timestamptz,
  interviewers jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);
create index interviews_user_idx on public.interviews(user_id, scheduled_at);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  base numeric, variable numeric, equity text, currency text, benefits text, vacation text,
  details jsonb not null default '{}'::jsonb,
  decision text check (decision in ('pending','accepted','declined','negotiating')) default 'pending',
  created_at timestamptz not null default now()
);

-- ───────────────────────── activity, feedback, reviews ─────────────────────────
create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null default 'you' check (kind in ('you','hyro','system')),
  text text not null check (char_length(text) <= 500),
  job_id uuid references public.jobs(id) on delete set null
);
create index activity_user_idx on public.activity_events(user_id, at desc);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  text text not null check (char_length(text) <= 4000),
  area text[] not null default '{}',
  view text,
  job_id uuid references public.jobs(id) on delete set null,
  status text not null default 'new' check (status in ('new','planned','done','wont')),
  response text
);
create index feedback_user_idx on public.feedback(user_id, at desc);

create table public.strategy_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  working text, under text, change text, next text
);
create index strategy_reviews_user_idx on public.strategy_reviews(user_id, at desc);

-- ───────────────────────── AI memory, consent, notifications ─────────────────────────
create table public.ai_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value text not null check (char_length(value) <= 2000),
  source text not null default 'user',
  created_at timestamptz not null default now(),
  unique (user_id, key)
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('terms','privacy','ai_processing','automation_assisted','automation_autopilot','account_creation','connected_accounts')),
  version text not null,
  granted boolean not null,
  details jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index consents_user_idx on public.consents(user_id, kind, at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  title text not null,             -- never contains private details; safe for lock screens
  body text,
  link text,
  read_at timestamptz
);
create index notifications_user_idx on public.notifications(user_id, at desc);

-- ───────────────────────── automation ─────────────────────────
-- Autopilot rules. Writable only by the server after re-authentication (aal2).
create table public.automation_permissions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  autopilot_enabled boolean not null default false,
  enabled_at timestamptz,
  rules jsonb not null default '{}'::jsonb,      -- minScore, roles, excluded, locations, platforms, dailyLimit, perEmployer...
  authorization_text text,                       -- exact wording the user agreed to
  authorized_ip_hash text,
  updated_at timestamptz not null default now()
);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service text not null,                         -- e.g. workday, greenhouse, linkedin, gmail
  portal text,                                   -- employer or portal name
  domain text,
  account_email text,
  auth_method text not null default 'user_assisted' check (auth_method in ('oauth','user_assisted','session','password_manager','none')),
  status text not null default 'not_connected' check (status in ('not_connected','connected','expired','needs_verification','revoked')),
  scopes text[] not null default '{}',
  last_used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  -- No credential or session material is ever stored in this table.
  unique (user_id, service, domain, account_email)
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('submit_application','create_account','verify_login','missing_answer','send_outreach','confirm_salary','reconnect','review_interview','human_check','other')),
  job_id uuid references public.jobs(id) on delete cascade,
  title text not null,
  what_happened text, why_needed text, recommended text, after text,
  est_seconds int,
  payload jsonb not null default '{}'::jsonb,     -- what exactly would be authorized
  status text not null default 'pending' check (status in ('pending','approved','declined','expired','done','cancelled')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  expires_at timestamptz
);
create index approvals_user_pending_idx on public.approvals(user_id, status, created_at desc);

create table public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('pipeline','evaluate','discover','prep','revise','fill_application','submit_application','extract_resume','review')),
  job_id uuid references public.jobs(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','running','waiting_user','completed','failed','cancelled')),
  idempotency_key text,
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  summary text,
  attempts int not null default 0,
  max_attempts int not null default 3,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index background_jobs_idem_uniq on public.background_jobs(user_id, idempotency_key)
  where idempotency_key is not null and status in ('queued','running','waiting_user');
create index background_jobs_ready_idx on public.background_jobs(status, run_after);
create index background_jobs_user_idx on public.background_jobs(user_id, created_at desc);
create trigger background_jobs_touch before update on public.background_jobs for each row execute function public.touch_updated_at();

-- ───────────────────────── usage, entitlements, audit ─────────────────────────
create table public.usage_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,                  -- ai_call | web_search | sandbox_minutes | ui_action
  model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(10,5) not null default 0,
  meta jsonb not null default '{}'::jsonb
);
create index usage_user_at_idx on public.usage_records(user_id, at desc);

create table public.entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'private_beta',
  monthly_ai_budget_usd numeric(8,2) not null default 3.00,
  daily_ai_calls int not null default 60,
  monthly_submissions int not null default 60,
  features text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  at timestamptz not null default now(),
  actor text not null default 'user',     -- user | server | worker | admin
  action text not null,
  target text,
  ip_hash text,
  meta jsonb not null default '{}'::jsonb -- never secrets or document contents
);
create index audit_user_idx on public.audit_events(user_id, at desc);

-- ───────────────────────── new-user bootstrap ─────────────────────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(user_id, display_name, mission_start)
    values (new.id, split_part(coalesce(new.raw_user_meta_data->>'name', ''), ' ', 1), current_date)
    on conflict do nothing;
  insert into public.career_preferences(user_id) values (new.id) on conflict do nothing;
  insert into public.user_settings(user_id) values (new.id) on conflict do nothing;
  insert into public.automation_permissions(user_id) values (new.id) on conflict do nothing;
  insert into public.entitlements(user_id) values (new.id) on conflict do nothing;
  insert into public.audit_events(user_id, actor, action) values (new.id, 'server', 'account.created');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
