-- Advisor fixes after the first apply on Supabase.
-- 1. The signup trigger function must not be callable through the REST API.
revoke execute on function public.handle_new_user() from anon, authenticated;

-- 2. Cover every foreign key with an index (RLS filters and cascades use them).
create index if not exists commitments_task_fk_idx on public.commitments (task_id, user_id);
create index if not exists evidence_session_fk_idx on public.evidence (session_id, user_id);
create index if not exists evidence_task_fk_idx on public.evidence (task_id, user_id);
create index if not exists evidence_user_idx on public.evidence (user_id);
create index if not exists goals_user_idx on public.goals (user_id);
create index if not exists interruptions_session_fk_idx on public.interruptions (session_id, user_id);
create index if not exists interruptions_user_idx on public.interruptions (user_id);
create index if not exists projects_goal_fk_idx on public.projects (goal_id, user_id);
create index if not exists projects_user_idx on public.projects (user_id);
create index if not exists sessions_task_fk_idx on public.sessions (task_id, user_id);
create index if not exists tasks_goal_fk_idx on public.tasks (goal_id, user_id);
create index if not exists tasks_project_fk_idx on public.tasks (project_id, user_id);
create index if not exists verifications_evidence_fk_idx on public.verifications (evidence_id, user_id);
create index if not exists verifications_task_fk_idx on public.verifications (task_id, user_id);
create index if not exists verifications_user_idx on public.verifications (user_id);
-- Superseded by the composite FK indexes above.
drop index if exists public.evidence_task_idx;
drop index if exists public.verifications_task_idx;
