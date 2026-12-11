-- THE OPERATOR: core schema for the MVP (spec §6).
-- UUID keys, UTC timestamps (timestamptz), explicit ownership, RLS on every user table.
-- Cross-table references use composite (id, user_id) foreign keys, so a row can
-- never point at another user's row even if a client sends a foreign id.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- helpers

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- users

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  timezone text not null default 'Europe/Rome',
  locale text not null default 'it-IT',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every new auth user gets a profile and default preferences.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id) values (new.id) on conflict do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public;

create table public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references public.users (id) on delete cascade,
  voice_enabled boolean not null default true,
  voice_response_enabled boolean not null default false,
  coaching_intensity text not null default 'standard'
    check (coaching_intensity in ('gentle', 'standard', 'firm')),
  default_focus_duration integer not null default 50 check (default_focus_duration between 5 and 480),
  privacy_settings jsonb not null default '{}'::jsonb,
  notification_preferences jsonb not null default '{}'::jsonb
);

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- goals, projects, tasks

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  description text,
  area text not null default 'other',
  priority smallint not null default 3 check (priority between 1 and 5),
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  goal_id uuid,
  title text not null check (length(title) between 1 and 200),
  description text,
  status text not null default 'active' check (status in ('active', 'paused', 'done', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

-- Task status and verification status are separate (TASK-005, VERIFY-007).
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  project_id uuid,
  goal_id uuid,
  title text not null check (length(title) between 1 and 200),
  description text,
  area text not null default 'other',
  priority smallint not null default 3 check (priority between 1 and 5),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'completed_claimed', 'cancelled', 'postponed')),
  verification_status text not null default 'not_requested'
    check (verification_status in ('not_requested', 'pending', 'evidence_received', 'in_progress',
      'verified', 'partially_verified', 'not_verified', 'insufficient_evidence', 'waived', 'disputed')),
  estimated_minutes integer check (estimated_minutes > 0),
  due_at timestamptz,
  scheduled_start_at timestamptz,
  scheduled_end_at timestamptz,
  recurrence_rule text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (scheduled_end_at is null or scheduled_start_at is null or scheduled_end_at > scheduled_start_at),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

-- ---------------------------------------------------------------- commitments

create table public.commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  task_id uuid,
  title text not null check (length(title) between 1 and 200),
  commitment_type text not null default 'other',
  start_at timestamptz not null,
  end_at timestamptz not null,
  timezone text not null,
  source text not null default 'native' check (source in ('native', 'voice', 'text', 'imported')),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'done', 'cancelled', 'postponed')),
  external_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (end_at > start_at),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id)
);

-- ---------------------------------------------------------------- focus sessions

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  task_id uuid,
  started_at timestamptz not null,
  ended_at timestamptz,
  planned_minutes integer not null check (planned_minutes > 0),
  actual_minutes integer check (actual_minutes >= 0),
  status text not null default 'active'
    check (status in ('active', 'paused', 'completed', 'abandoned', 'expired')),
  interruption_count integer not null default 0 check (interruption_count >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (ended_at is null or ended_at >= started_at),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id)
);

create table public.interruptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  session_id uuid not null,
  occurred_at timestamptz not null default now(),
  category text,
  duration_seconds integer check (duration_seconds >= 0),
  user_explanation text,
  recovery_action text,
  foreign key (session_id, user_id) references public.sessions (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------- evidence & verification

create table public.evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  task_id uuid not null,
  session_id uuid,
  evidence_type text not null check (evidence_type in ('self_report', 'photo', 'file', 'oral', 'session', 'integration')),
  storage_path text,
  mime_type text,
  metadata jsonb not null default '{}'::jsonb,
  captured_at timestamptz,
  uploaded_at timestamptz not null default now(),
  retention_until timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (session_id, user_id) references public.sessions (id, user_id) on delete set null (session_id)
);

create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  task_id uuid not null,
  evidence_id uuid,
  method text not null,
  status text not null
    check (status in ('not_requested', 'pending', 'evidence_received', 'in_progress',
      'verified', 'partially_verified', 'not_verified', 'insufficient_evidence', 'waived', 'disputed')),
  confidence numeric(4, 3) check (confidence between 0 and 1),
  rationale text,
  rubric jsonb not null default '{}'::jsonb,
  reviewer text not null default 'user' check (reviewer in ('user', 'automated', 'ai')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (evidence_id, user_id) references public.evidence (id, user_id) on delete set null (evidence_id)
);

-- ---------------------------------------------------------------- audit log (append-only)

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  actor text not null,
  action text not null,
  target_type text not null,
  target_id uuid,
  scope text,
  before_state jsonb,
  after_state jsonb,
  result text not null check (result in ('success', 'failure', 'rejected')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- triggers & indexes

do $$
declare t text;
begin
  foreach t in array array['users', 'goals', 'projects', 'tasks', 'commitments'] loop
    execute format('create trigger %I_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_user_scheduled_idx on public.tasks (user_id, scheduled_start_at);
create index commitments_user_start_idx on public.commitments (user_id, start_at);
create index sessions_user_started_idx on public.sessions (user_id, started_at);
create index evidence_task_idx on public.evidence (task_id);
create index verifications_task_idx on public.verifications (task_id);
create index audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);

-- ---------------------------------------------------------------- row level security

alter table public.users enable row level security;
create policy users_self on public.users for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['user_preferences', 'goals', 'projects', 'tasks', 'commitments',
                           'sessions', 'interruptions', 'evidence', 'verifications'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I_owner on public.%I for all to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t, t);
  end loop;
end $$;

-- Audit log: owners read and append; nobody edits or deletes history through the API.
alter table public.audit_logs enable row level security;
create policy audit_logs_read on public.audit_logs for select to authenticated using (user_id = (select auth.uid()));
create policy audit_logs_append on public.audit_logs for insert to authenticated with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- privileges

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.users, public.user_preferences, public.goals, public.projects, public.tasks,
  public.commitments, public.sessions, public.interruptions, public.evidence, public.verifications
  to authenticated;
grant select, insert on public.audit_logs to authenticated;
revoke update, delete, truncate on public.audit_logs from authenticated;
revoke all on all tables in schema public from anon;
