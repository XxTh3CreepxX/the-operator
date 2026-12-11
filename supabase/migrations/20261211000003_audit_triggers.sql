-- Audit every write to user data from inside the database (spec §11: authenticate ->
-- ... -> execute -> audit). Atomic with the write and impossible for a client to skip.
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := coalesce(new.user_id, old.user_id);
begin
  insert into public.audit_logs (user_id, actor, action, target_type, target_id, scope, before_state, after_state, result)
  values (
    owner,
    case when auth.uid() is null then 'system' else 'user' end,
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    coalesce(new.id, old.id),
    'user_data',
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    'success'
  );
  return coalesce(new, old);
end $$;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['goals', 'projects', 'tasks', 'commitments', 'sessions', 'evidence', 'verifications'] loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function public.audit_row_change()', t, t);
  end loop;
end $$;

-- Now that the database writes the audit trail, clients may only read it.
drop policy if exists audit_logs_append on public.audit_logs;
revoke insert on public.audit_logs from authenticated;
